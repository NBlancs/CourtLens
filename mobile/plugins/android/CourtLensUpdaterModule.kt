package com.courtlens.mobile

import android.app.PendingIntent
import android.content.Intent
import android.content.pm.PackageInstaller
import android.net.Uri
import android.os.Build
import android.provider.Settings
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.io.FileInputStream
import java.lang.ref.WeakReference
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Native Android module exposing resumable APK downloads and in-app PackageInstaller installs.
 */
class CourtLensUpdaterModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  private val worker = Executors.newSingleThreadExecutor()
  private val quick = Executors.newSingleThreadExecutor()
  private val downloading = AtomicBoolean(false)
  private val cancelled = AtomicBoolean(false)

  init {
    active = WeakReference(this)
  }

  override fun getName(): String = "CourtLensUpdater"

  @ReactMethod
  fun getInfo(promise: Promise) {
    quick.execute {
      try {
        CourtLensApkStore.pruneApks(reactContext)
        val ready = CourtLensApkStore.readyApk(reactContext)
        val map = Arguments.createMap().apply {
          putInt("nativeVersionCode", BuildConfig.VERSION_CODE)
          putString("nativeVersionName", BuildConfig.VERSION_NAME)
          putBoolean("isDebug", BuildConfig.DEBUG)
          putArray("signerSha256", Arguments.fromList(CourtLensApkStore.installedSignerSha256(reactContext)))
          putArray("supportedAbis", Arguments.fromList(Build.SUPPORTED_ABIS.toList()))
          ready?.let {
            putString("readyApkVersion", it.version)
            if (it.sha256 != null) putString("readyApkSha256", it.sha256)
          }
        }
        promise.resolve(map)
      } catch (error: Exception) {
        promise.reject("E_INFO", error.message, error)
      }
    }
  }

  @ReactMethod
  fun downloadApk(options: ReadableMap, promise: Promise) {
    if (!downloading.compareAndSet(false, true)) {
      promise.reject("E_BUSY", "An update download is already in progress.")
      return
    }
    cancelled.set(false)
    val url = options.getString("url") ?: ""
    val version = options.getString("version") ?: ""
    val size = if (options.hasKey("size") && !options.isNull("size")) options.getDouble("size").toLong() else 0L
    val sha256 = options.getString("sha256") ?: ""

    worker.execute {
      try {
        CourtLensApkStore.downloadApk(
          context = reactContext,
          url = url,
          version = version,
          expectedSize = size,
          expectedSha256 = sha256,
          isCancelled = { cancelled.get() },
          onProgress = { received, total -> emitProgress(received, total) },
        )
        promise.resolve(true)
      } catch (error: CourtLensApkStore.OtaException) {
        promise.reject(error.code, error.message, error)
      } catch (error: Exception) {
        promise.reject("E_DOWNLOAD", "The update could not be downloaded. Try again.", error)
      } finally {
        downloading.set(false)
      }
    }
  }

  @ReactMethod
  fun canInstallApks(promise: Promise) {
    val allowed = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      reactContext.packageManager.canRequestPackageInstalls()
    } else {
      true
    }
    promise.resolve(allowed)
  }

  @ReactMethod
  fun openInstallPermissionSettings(promise: Promise) {
    try {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
        promise.resolve(true)
        return
      }
      val intent = Intent(
        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
        Uri.parse("package:${reactContext.packageName}"),
      ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      (reactContext.currentActivity ?: reactContext).startActivity(intent)
      promise.resolve(true)
    } catch (error: Exception) {
      promise.reject("E_SETTINGS", "Could not open Android install permission settings.", error)
    }
  }

  @ReactMethod
  fun installApk(options: ReadableMap, promise: Promise) {
    val version = options.getString("version") ?: ""
    val sha256 = options.getString("sha256") ?: ""
    worker.execute {
      try {
        val apk = CourtLensApkStore.verifiedApk(reactContext, version, sha256)
        if (apk == null) {
          promise.reject(
            "E_VERIFY",
            "The downloaded update is missing or changed on disk. Download it again.",
          )
          return@execute
        }
        CourtLensApkStore.apkProblem(reactContext, apk)?.let { problem ->
          promise.reject("E_SIGNER", problem)
          return@execute
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
          !reactContext.packageManager.canRequestPackageInstalls()
        ) {
          promise.reject("E_PERMISSION", "Allow CourtLens to install app updates first.")
          return@execute
        }
        val installer = reactContext.packageManager.packageInstaller
        runCatching {
          for (existing in installer.mySessions) {
            if (!existing.isActive) {
              runCatching { installer.abandonSession(existing.sessionId) }
            }
          }
        }
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
          setAppPackageName(reactContext.packageName)
          setSize(apk.length())
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            setInstallReason(android.content.pm.PackageManager.INSTALL_REASON_USER)
          }
        }
        val sessionId = installer.createSession(params)
        try {
          installer.openSession(sessionId).use { session ->
            session.openWrite("courtlens.apk", 0, apk.length()).use { output ->
              FileInputStream(apk).use { input -> input.copyTo(output, 1024 * 1024) }
              session.fsync(output)
            }
            val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
              PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE
            } else {
              PendingIntent.FLAG_UPDATE_CURRENT
            }
            val status = PendingIntent.getBroadcast(
              reactContext,
              sessionId,
              Intent(reactContext, CourtLensApkInstallReceiver::class.java).setPackage(reactContext.packageName),
              flags,
            )
            CourtLensApkStore.markInstalling(reactContext, version)
            session.commit(status.intentSender)
          }
        } catch (error: Exception) {
          runCatching { installer.abandonSession(sessionId) }
          throw error
        }
        promise.resolve(true)
      } catch (error: Exception) {
        promise.reject(
          "E_INSTALL",
          "Android could not start installing the update: ${error.message}",
          error,
        )
      }
    }
  }

  @ReactMethod
  fun cancelDownload() {
    cancelled.set(true)
  }

  @ReactMethod
  fun addListener(eventName: String) = Unit

  @ReactMethod
  fun removeListeners(count: Double) = Unit

  internal fun emitInstallStatus(status: String, message: String?) {
    if (!reactContext.hasActiveReactInstance()) return
    val payload = Arguments.createMap().apply {
      putString("status", status)
      putString("message", message)
    }
    reactContext.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      .emit(EVENT_INSTALL_STATUS, payload)
  }

  private fun emitProgress(received: Long, total: Long) {
    if (!reactContext.hasActiveReactInstance()) return
    val payload = Arguments.createMap().apply {
      putDouble("received", received.toDouble())
      putDouble("total", total.toDouble())
    }
    reactContext.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      .emit(EVENT_PROGRESS, payload)
  }

  override fun invalidate() {
    cancelled.set(true)
    worker.shutdown()
    quick.shutdown()
    super.invalidate()
  }

  companion object {
    const val EVENT_PROGRESS = "CourtLensUpdaterProgress"
    const val EVENT_INSTALL_STATUS = "CourtLensUpdaterInstallStatus"

    private var active: WeakReference<CourtLensUpdaterModule>? = null

    fun reportInstallStatus(status: String, message: String?) {
      active?.get()?.emitInstallStatus(status, message)
    }
  }
}
