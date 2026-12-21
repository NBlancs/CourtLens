package com.courtlens.mobile

import android.content.Context
import android.content.pm.PackageManager
import android.content.pm.Signature
import android.os.Build
import android.os.StatFs
import android.util.Log
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/**
 * Stores and verifies downloaded CourtLens APK updates in app-private storage,
 * supporting resumable GitHub release downloads and pre-install verification.
 */
object CourtLensApkStore {
  private const val TAG = "CourtLensOta"
  private const val APK_DIR = "updates/apk"
  private const val INSTALLING_FILE = "installing.json"
  private const val MAX_APK_BYTES = 2L * 1024 * 1024 * 1024
  private const val CONNECT_TIMEOUT_MS = 20_000
  private const val READ_TIMEOUT_MS = 60_000

  private val APK_NAME = Regex("""^courtlens-(.+)\.apk$""")
  private val SHA256_HEX = Regex("^[a-f0-9]{64}$")
  private val ALLOWED_HOSTS = setOf(
    "github.com",
    "objects.githubusercontent.com",
    "release-assets.githubusercontent.com",
  )

  class OtaException(val code: String, message: String) : Exception(message)

  private fun apkDir(context: Context): File = File(context.filesDir, APK_DIR)

  private fun safeToken(version: String): String =
    version.trim().replace(Regex("[^A-Za-z0-9._-]"), "_")

  private fun apkFile(context: Context, version: String): File =
    File(apkDir(context), "courtlens-${safeToken(version)}.apk")

  private fun apkShaFile(context: Context, version: String): File =
    File(apkDir(context), "courtlens-${safeToken(version)}.sha256")

  private fun apkPartFile(context: Context, version: String): File =
    File(apkDir(context), "courtlens-${safeToken(version)}.part")

  data class ReadyApk(val version: String, val sha256: String?)

  private fun currentVersionCode(context: Context): Long {
    val info = context.packageManager.getPackageInfo(context.packageName, 0)
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      info.longVersionCode
    } else {
      @Suppress("DEPRECATION")
      info.versionCode.toLong()
    }
  }

  private fun archiveVersionCode(archive: android.content.pm.PackageInfo): Long =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      archive.longVersionCode
    } else {
      @Suppress("DEPRECATION")
      archive.versionCode.toLong()
    }

  fun readyApk(context: Context): ReadyApk? {
    val dir = apkDir(context)
    val files = dir.listFiles() ?: return null
    val newest = files
      .mapNotNull { file -> APK_NAME.find(file.name)?.let { file to it.groupValues[1] } }
      .maxByOrNull { (file, _) -> file.lastModified() } ?: return null
    val shaFile = File(dir, "courtlens-${newest.second}.sha256")
    val sha = try {
      shaFile.takeIf { it.isFile }?.readText()?.trim()?.takeIf { SHA256_HEX.matches(it) }
    } catch (_: Exception) {
      null
    }
    return ReadyApk(newest.second, sha)
  }

  fun pruneApks(context: Context) {
    val currentCode = runCatching { currentVersionCode(context) }.getOrDefault(0L)
    val pm = context.packageManager
    apkDir(context).listFiles()?.forEach { file ->
      if (file.name == INSTALLING_FILE) return@forEach
      val match = APK_NAME.find(file.name) ?: return@forEach
      val archive = pm.getPackageArchiveInfo(file.absolutePath, 0)
      if (archive == null || archiveVersionCode(archive) <= currentCode) {
        file.delete()
        File(file.parentFile, "courtlens-${match.groupValues[1]}.sha256").delete()
      }
    }
  }

  private fun checkedUrl(url: String): URL {
    val parsed = try {
      URL(url)
    } catch (_: Exception) {
      throw OtaException("E_VERIFY", "The update has an invalid download address.")
    }
    val host = parsed.host.lowercase()
    if (parsed.protocol != "https" || host !in ALLOWED_HOSTS) {
      throw OtaException("E_VERIFY", "Updates are only downloaded from GitHub over HTTPS.")
    }
    return parsed
  }

  private fun sha256Of(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    FileInputStream(file).use { input ->
      val buffer = ByteArray(1024 * 1024)
      while (true) {
        val read = input.read(buffer)
        if (read < 0) break
        digest.update(buffer, 0, read)
      }
    }
    return digest.digest().joinToString("") { "%02x".format(it) }
  }

  fun downloadApk(
    context: Context,
    url: String,
    version: String,
    expectedSize: Long,
    expectedSha256: String,
    isCancelled: () -> Boolean,
    onProgress: (received: Long, total: Long) -> Unit,
  ) {
    val safeVersion = safeToken(version)
    if (safeVersion.isBlank()) {
      throw OtaException("E_VERIFY", "The update version is missing.")
    }
    if (expectedSize < 0 || expectedSize > MAX_APK_BYTES) {
      throw OtaException("E_VERIFY", "The update has an invalid size, so it was not downloaded.")
    }
    val normalizedSha = expectedSha256.trim().lowercase()
    if (normalizedSha.isNotEmpty() && !SHA256_HEX.matches(normalizedSha)) {
      throw OtaException("E_VERIFY", "The update has an invalid SHA-256 checksum.")
    }

    val parsed = checkedUrl(url)
    val dir = apkDir(context)
    dir.mkdirs()

    val target = apkFile(context, safeVersion)
    val shaFile = apkShaFile(context, safeVersion)
    if (target.isFile && (expectedSize == 0L || target.length() == expectedSize)) {
      val actual = sha256Of(target)
      if (normalizedSha.isEmpty() || actual == normalizedSha) {
        shaFile.writeText(actual)
        val doneSize = if (expectedSize > 0) expectedSize else target.length()
        onProgress(doneSize, doneSize)
        return
      }
      target.delete()
      shaFile.delete()
    }

    val partial = apkPartFile(context, safeVersion)
    dir.listFiles()?.forEach {
      if (it != partial && it.name != INSTALLING_FILE) it.delete()
    }

    val alreadyHave = if (partial.isFile && expectedSize > 0L) partial.length().coerceAtMost(expectedSize) else 0L
    val needed = if (expectedSize > 0L) (expectedSize - alreadyHave) + expectedSize + 100L * 1024 * 1024 else 200L * 1024 * 1024
    if (StatFs(dir.absolutePath).availableBytes < needed) {
      throw OtaException(
        "E_STORAGE",
        "CourtLens needs about ${needed / 1024 / 1024} MB free to download and install the update.",
      )
    }

    val actualSha = fetch(
      url = parsed,
      destination = partial,
      expectedSize = expectedSize,
      expectedSha256 = normalizedSha,
      isCancelled = isCancelled,
      onProgress = onProgress,
    )
    target.delete()
    if (!partial.renameTo(target)) {
      partial.delete()
      throw OtaException("E_DOWNLOAD", "The downloaded update could not be saved. Try again.")
    }
    shaFile.writeText(actualSha)
  }

  private fun fetch(
    url: URL,
    destination: File,
    expectedSize: Long,
    expectedSha256: String,
    isCancelled: () -> Boolean,
    onProgress: (received: Long, total: Long) -> Unit,
  ): String {
    var offset = if (destination.isFile) destination.length() else 0L
    if (expectedSize > 0L && offset > expectedSize) {
      destination.delete()
      offset = 0L
    }

    val digest = MessageDigest.getInstance("SHA-256")
    if (offset > 0L) {
      FileInputStream(destination).use { input ->
        val buffer = ByteArray(1024 * 1024)
        while (true) {
          val read = input.read(buffer)
          if (read < 0) break
          digest.update(buffer, 0, read)
        }
      }
      if (expectedSize > 0L && offset == expectedSize) {
        val existingSha = digest.digest().joinToString("") { "%02x".format(it) }
        if (expectedSha256.isEmpty() || existingSha == expectedSha256) {
          onProgress(expectedSize, expectedSize)
          return existingSha
        }
        destination.delete()
        offset = 0L
        digest.reset()
      }
    }

    val connection = try {
      (url.openConnection() as HttpURLConnection).apply {
        connectTimeout = CONNECT_TIMEOUT_MS
        readTimeout = READ_TIMEOUT_MS
        instanceFollowRedirects = true
        setRequestProperty("Accept", "application/octet-stream")
        setRequestProperty("User-Agent", "CourtLens-Android")
        if (offset > 0L) setRequestProperty("Range", "bytes=$offset-")
      }
    } catch (_: Exception) {
      throw OtaException("E_NETWORK", "Could not reach GitHub. Check your connection and try again.")
    }

    try {
      val status = try {
        connection.responseCode
      } catch (_: Exception) {
        throw OtaException("E_NETWORK", "Could not reach GitHub. Check your connection and try again.")
      }
      val append = when {
        offset > 0L && status == HttpURLConnection.HTTP_PARTIAL -> true
        status == HttpURLConnection.HTTP_OK -> false
        status == 416 -> {
          destination.delete()
          throw OtaException("E_NETWORK", "The partial download expired. Tap Try again to restart.")
        }
        else -> throw OtaException("E_NETWORK", "GitHub answered HTTP $status for the update download.")
      }
      if (connection.url.protocol != "https") {
        throw OtaException("E_VERIFY", "The download redirected away from HTTPS, so it was stopped.")
      }
      if (!append && offset > 0L) {
        offset = 0L
        digest.reset()
      }

      val totalSize = if (expectedSize > 0L) {
        expectedSize
      } else {
        val cl = connection.contentLengthLong
        if (cl > 0L) offset + cl else 0L
      }

      var received = offset
      var lastReport = 0L
      try {
        connection.inputStream.use { input ->
          FileOutputStream(destination, append).use { output ->
            val buffer = ByteArray(64 * 1024)
            while (true) {
              if (isCancelled()) throw OtaException("E_CANCELLED", "The update download was cancelled.")
              val read = input.read(buffer)
              if (read < 0) break
              received += read
              if (expectedSize > 0L && received > expectedSize) {
                destination.delete()
                throw OtaException("E_VERIFY", "The update exceeded its expected size and was discarded.")
              }
              digest.update(buffer, 0, read)
              output.write(buffer, 0, read)
              val now = System.currentTimeMillis()
              if (now - lastReport > 150) {
                lastReport = now
                onProgress(received, totalSize)
              }
            }
          }
        }
      } catch (error: OtaException) {
        throw error
      } catch (_: Exception) {
        if (isCancelled()) throw OtaException("E_CANCELLED", "The update download was cancelled.")
        throw OtaException("E_NETWORK", "The download stopped early. Check your connection and try again.")
      }

      if (expectedSize > 0L && received != expectedSize) {
        throw OtaException("E_NETWORK", "The download ended early. Try again to resume.")
      }
      val actualSha = digest.digest().joinToString("") { "%02x".format(it) }
      if (expectedSha256.isNotEmpty() && actualSha != expectedSha256) {
        destination.delete()
        throw OtaException("E_VERIFY", "The update failed its SHA-256 verification check, so it was discarded.")
      }
      onProgress(received, if (totalSize > 0L) totalSize else received)
      return actualSha
    } finally {
      connection.disconnect()
    }
  }

  fun verifiedApk(context: Context, version: String, expectedSha256: String): File? {
    val file = apkFile(context, version)
    if (!file.isFile) return null
    val norm = expectedSha256.trim().lowercase()
    if (norm.isNotEmpty() && sha256Of(file) != norm) {
      file.delete()
      apkShaFile(context, version).delete()
      return null
    }
    return file
  }

  private fun digestOf(signature: Signature): String =
    MessageDigest.getInstance("SHA-256").digest(signature.toByteArray()).joinToString("") { "%02x".format(it) }

  fun installedSignerSha256(context: Context): List<String> = try {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      val info = context.packageManager.getPackageInfo(context.packageName, PackageManager.GET_SIGNING_CERTIFICATES)
      info.signingInfo?.apkContentsSigners?.map(::digestOf) ?: emptyList()
    } else {
      @Suppress("DEPRECATION")
      val info = context.packageManager.getPackageInfo(context.packageName, PackageManager.GET_SIGNATURES)
      @Suppress("DEPRECATION")
      info.signatures?.map(::digestOf) ?: emptyList()
    }
  } catch (_: Exception) {
    emptyList()
  }

  fun apkProblem(context: Context, apk: File): String? {
    val pm = context.packageManager
    val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      PackageManager.GET_SIGNING_CERTIFICATES
    } else {
      @Suppress("DEPRECATION")
      PackageManager.GET_SIGNATURES
    }
    val archive = pm.getPackageArchiveInfo(apk.absolutePath, flags)
      ?: return "The downloaded update is not a valid Android package, so it was not installed."
    if (archive.packageName != context.packageName) {
      return "The downloaded update is for a different application, so it was not installed."
    }
    val installedCode = currentVersionCode(context)
    val archiveCode = archiveVersionCode(archive)
    if (archiveCode <= installedCode) {
      return "This APK (build $archiveCode) is not newer than the installed CourtLens build ($installedCode)."
    }
    val installed = installedSignerSha256(context).toSet()
    val accepted: Set<String> = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      val signing = archive.signingInfo ?: return null
      val list = if (signing.hasPastSigningCertificates()) signing.signingCertificateHistory else signing.apkContentsSigners
      list?.map(::digestOf)?.toSet() ?: return null
    } else {
      @Suppress("DEPRECATION")
      archive.signatures?.map(::digestOf)?.toSet() ?: return null
    }
    if (installed.isNotEmpty() && installed.none { it in accepted }) {
      return "This copy of CourtLens uses a different signing certificate, so Android cannot update it in place. " +
        "Install this version once from the GitHub release page; future releases will install in place."
    }
    return null
  }

  fun markInstalling(context: Context, versionName: String) {
    try {
      val dir = apkDir(context)
      dir.mkdirs()
      File(dir, INSTALLING_FILE).writeText(
        JSONObject()
          .put("previousVersionCode", currentVersionCode(context))
          .put("versionName", versionName)
          .toString(),
      )
    } catch (error: Exception) {
      Log.w(TAG, "Could not record installing state", error)
    }
  }

  fun takeCompletedInstall(context: Context): String? {
    val file = File(apkDir(context), INSTALLING_FILE)
    if (!file.isFile) return null
    return try {
      val json = JSONObject(file.readText())
      val prevCode = json.optLong("previousVersionCode", -1L)
      if (currentVersionCode(context) > prevCode) json.optString("versionName") else null
    } catch (_: Exception) {
      null
    } finally {
      file.delete()
    }
  }
}
