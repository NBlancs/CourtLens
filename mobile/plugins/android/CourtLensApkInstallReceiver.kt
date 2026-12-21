package com.courtlens.mobile

import android.app.ActivityManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat

/**
 * Handles status callbacks from Android's [PackageInstaller] for CourtLens in-app updates.
 */
class CourtLensApkInstallReceiver : BroadcastReceiver() {

  override fun onReceive(context: Context, intent: Intent) {
    val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
    when (status) {
      PackageInstaller.STATUS_PENDING_USER_ACTION -> {
        val confirm = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
          intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)
        } else {
          @Suppress("DEPRECATION")
          intent.getParcelableExtra(Intent.EXTRA_INTENT)
        }
        if (confirm == null) {
          CourtLensUpdaterModule.reportInstallStatus(
            "failure",
            "Android did not open its install confirmation dialog. Try again.",
          )
          return
        }
        confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        if (isInForeground()) {
          try {
            context.startActivity(confirm)
            CourtLensUpdaterModule.reportInstallStatus("confirming", null)
            return
          } catch (error: Exception) {
            Log.w(TAG, "Could not show install confirmation directly", error)
          }
        }
        if (CourtLensUpdateNotifications.showConfirm(context, confirm)) {
          CourtLensUpdaterModule.reportInstallStatus("confirming", null)
        } else {
          CourtLensUpdaterModule.reportInstallStatus(
            "failure",
            "Android could not show its install prompt. Open CourtLens and tap Install again.",
          )
        }
      }

      PackageInstaller.STATUS_SUCCESS -> {
        CourtLensUpdateNotifications.cancelConfirm(context)
        CourtLensUpdaterModule.reportInstallStatus("success", null)
      }

      else -> {
        val detail = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)
        Log.w(TAG, "Install ended with status $status: $detail")
        CourtLensUpdateNotifications.cancelConfirm(context)
        CourtLensUpdaterModule.reportInstallStatus(
          if (status == PackageInstaller.STATUS_FAILURE_ABORTED) "cancelled" else "failure",
          describe(status),
        )
      }
    }
  }

  private fun isInForeground(): Boolean {
    val state = ActivityManager.RunningAppProcessInfo()
    ActivityManager.getMyMemoryState(state)
    return state.importance <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND
  }

  private fun describe(status: Int): String = when (status) {
    PackageInstaller.STATUS_FAILURE_ABORTED -> "The update was cancelled."
    PackageInstaller.STATUS_FAILURE_BLOCKED -> "Android blocked installing the update."
    PackageInstaller.STATUS_FAILURE_CONFLICT ->
      "The update uses a different signing key, so Android refused an in-place install. Download from GitHub instead."
    PackageInstaller.STATUS_FAILURE_INCOMPATIBLE -> "This update package is incompatible with this device."
    PackageInstaller.STATUS_FAILURE_INVALID -> "The downloaded APK is invalid and could not be installed."
    PackageInstaller.STATUS_FAILURE_STORAGE -> "Not enough free storage space to finish installing the update."
    else -> "The update could not be installed. Try again."
  }

  companion object {
    private const val TAG = "CourtLensApkInstall"
  }
}

/**
 * Cleans up staged APK files and posts a tap-to-open notice once Android finishes replacing the app.
 */
class CourtLensUpdateCompletedReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
    CourtLensUpdateNotifications.cancelConfirm(context)
    CourtLensApkStore.pruneApks(context)
    val version = CourtLensApkStore.takeCompletedInstall(context) ?: return
    CourtLensUpdateNotifications.showUpdated(context, version)
  }
}

internal object CourtLensUpdateNotifications {
  private const val CHANNEL_ID = "courtlens_app_updates"
  private const val CONFIRM_ID = 7401
  private const val UPDATED_ID = 7402

  private fun manager(context: Context): NotificationManager? {
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return null
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N && !manager.areNotificationsEnabled()) return null
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && manager.getNotificationChannel(CHANNEL_ID) == null) {
      manager.createNotificationChannel(
        NotificationChannel(CHANNEL_ID, "App updates", NotificationManager.IMPORTANCE_DEFAULT).apply {
          description = "Notifies when a CourtLens update needs confirmation or has finished installing"
          setSound(null, null)
        },
      )
    }
    return manager
  }

  fun showConfirm(context: Context, confirm: Intent): Boolean {
    val manager = manager(context) ?: return false
    return try {
      val tap = PendingIntent.getActivity(
        context,
        CONFIRM_ID,
        confirm,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
      manager.notify(
        CONFIRM_ID,
        NotificationCompat.Builder(context, CHANNEL_ID)
          .setSmallIcon(R.mipmap.ic_launcher)
          .setContentTitle("Finish updating CourtLens")
          .setContentText("Tap to confirm the Android update prompt.")
          .setContentIntent(tap)
          .setAutoCancel(true)
          .build(),
      )
      true
    } catch (error: Exception) {
      Log.w("CourtLensApkInstall", "Could not post install confirm notification", error)
      false
    }
  }

  fun cancelConfirm(context: Context) {
    (context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager)?.cancel(CONFIRM_ID)
  }

  fun showUpdated(context: Context, version: String) {
    val manager = manager(context) ?: return
    val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return
    try {
      val tap = PendingIntent.getActivity(
        context,
        UPDATED_ID,
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
      manager.notify(
        UPDATED_ID,
        NotificationCompat.Builder(context, CHANNEL_ID)
          .setSmallIcon(R.mipmap.ic_launcher)
          .setContentTitle(if (version.isBlank()) "CourtLens updated" else "CourtLens v$version is installed")
          .setContentText("Tap to open CourtLens and see what's new.")
          .setContentIntent(tap)
          .setAutoCancel(true)
          .build(),
      )
    } catch (error: Exception) {
      Log.w("CourtLensApkInstall", "Could not post update completed notification", error)
    }
  }
}
