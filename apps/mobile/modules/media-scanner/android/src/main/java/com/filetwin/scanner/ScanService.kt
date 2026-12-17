package com.filetwin.scanner

import android.app.ForegroundServiceStartNotAllowedException
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.drawable.Icon
import android.os.PowerManager
import android.os.SystemClock

/**
 * Keeps a scan going while the app is in the background, with a notification to follow or stop it.
 * The scan itself belongs to [Scanner], so it also works if Android refuses this service.
 */
internal class ScanService : Service() {
  private val scanner by lazy { Scanner.get(this) }
  private val notifications by lazy { getSystemService(NotificationManager::class.java) }
  private var wakeLock: PowerManager.WakeLock? = null
  private var lastUpdate = 0L
  @Volatile private var finished = false
  private val onChange: () -> Unit = { update() }

  override fun onBind(intent: Intent?) = null

  override fun onCreate() {
    super.onCreate()
    notifications.createNotificationChannel(
      NotificationChannel(CHANNEL, getString(R.string.scan_channel), NotificationManager.IMPORTANCE_LOW),
    )
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val stopping = intent?.action == ACTION_STOP
    if (stopping) scanner.stop(StopReason.USER)
    // Required shortly after every start, even if the scan has already finished.
    startForeground(RUNNING_ID, runningNotification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
    if (wakeLock == null) {
      // Without it, the processor sleeps soon after the screen turns off.
      wakeLock = getSystemService(PowerManager::class.java)
        .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "FileTwin:scan")
        .apply { acquire(LONGEST_SCAN_MS) }
      scanner.addListener(onChange)
    }
    if (stopping && scanner.progress == null) finish(StopReason.USER) else update()
    return START_NOT_STICKY
  }

  /** Android allows 6 hours a day in the background. The scan can be continued from the app. */
  override fun onTimeout(startId: Int, fgsType: Int) {
    scanner.stop(StopReason.TIME_LIMIT)
    // Given here, because the scanning thread may need a moment to stop.
    finish(StopReason.TIME_LIMIT)
  }

  override fun onDestroy() {
    scanner.removeListener(onChange)
    wakeLock?.takeIf { it.isHeld }?.release()
    super.onDestroy()
  }

  private fun update() {
    if (finished) return
    if (scanner.progress == null) {
      finish(scanner.stopReason)
      return
    }
    val now = SystemClock.elapsedRealtime()
    if (now - lastUpdate < UPDATE_INTERVAL_MS) return
    lastUpdate = now
    notifications.notify(RUNNING_ID, runningNotification())
  }

  @Synchronized
  private fun finish(reason: StopReason?) {
    if (finished) return
    finished = true
    stopForeground(STOP_FOREGROUND_REMOVE)
    if (!scanner.isVisible && reason != StopReason.USER) {
      notifications.notify(FINISHED_ID, finishedNotification(reason))
    }
    stopSelf()
  }

  /** Never shows file names, because notifications can be visible on the lock screen. */
  private fun runningNotification(): Notification {
    val progress = scanner.progress
    val builder = builder()
      .setContentTitle(getString(R.string.scan_running))
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .addAction(
        Notification.Action.Builder(
          Icon.createWithResource(this, R.drawable.ic_scan), getString(R.string.scan_stop),
          PendingIntent.getService(
            this, 0, Intent(this, ScanService::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_IMMUTABLE,
          ),
        ).build(),
      )
    if (progress == null || progress.bytesTotal == 0L) return builder.setProgress(0, 0, true).build()
    val percent = (progress.bytesDone * 100 / progress.bytesTotal).toInt().coerceIn(0, 100)
    if (progress.phase == "cooling") builder.setContentText(getString(R.string.scan_cooling))
    else builder.setContentText(
      getString(R.string.scan_progress, progress.filesDone, progress.filesTotal, percent),
    )
    return builder.setProgress(100, percent, false).build()
  }

  private fun finishedNotification(reason: StopReason?): Notification {
    val text = when (reason) {
      StopReason.LOW_BATTERY -> getString(R.string.scan_low_battery)
      StopReason.TIME_LIMIT -> getString(R.string.scan_time_limit)
      else -> if (scanner.failure != null) getString(R.string.scan_failed) else null
    }
    return builder()
      .setContentTitle(getString(if (text == null) R.string.scan_finished else R.string.scan_paused))
      .setContentText(text ?: getString(R.string.scan_ready, scanner.readyFiles()))
      .setAutoCancel(true)
      .build()
  }

  private fun builder() = Notification.Builder(this, CHANNEL)
    .setSmallIcon(R.drawable.ic_scan)
    .setContentIntent(
      PendingIntent.getActivity(
        this, 0, packageManager.getLaunchIntentForPackage(packageName), PendingIntent.FLAG_IMMUTABLE,
      ),
    )

  companion object {
    private const val CHANNEL = "scan"
    private const val ACTION_STOP = "com.filetwin.scanner.STOP"
    private const val RUNNING_ID = 1
    private const val FINISHED_ID = 2
    private const val UPDATE_INTERVAL_MS = 1_000L
    private const val LONGEST_SCAN_MS = 6 * 60 * 60 * 1000L

    fun start(context: Context) {
      context.getSystemService(NotificationManager::class.java).cancel(FINISHED_ID)
      try {
        context.startForegroundService(Intent(context, ScanService::class.java))
      } catch (_: ForegroundServiceStartNotAllowedException) {
        // The scan goes on while the app is open, and can be continued later.
      }
    }
  }
}
