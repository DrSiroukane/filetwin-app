package com.filetwin.scanner

import android.content.ContentValues
import android.content.Context
import android.os.Build
import android.os.Environment
import android.os.SystemClock
import android.provider.MediaStore
import java.io.File
import java.io.IOException
import java.time.Instant
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import java.util.concurrent.CopyOnWriteArraySet
import kotlin.concurrent.thread

internal class Progress(
  val phase: String,
  val filesDone: Int = 0,
  val filesTotal: Int = 0,
  val bytesDone: Long = 0,
  val bytesTotal: Long = 0,
)

/** Why a scan ended before the last file. The codes are used by the app's screen. */
internal enum class StopReason(val code: String) {
  USER("user"),
  LOW_BATTERY("low-battery"),
  TIME_LIMIT("time-limit"),
}

/** One per process, so that reloading the JavaScript never starts a second scan. */
internal class Scanner private constructor(context: Context) {
  private val context = context.applicationContext
  val library = MediaLibrary(this.context)
  private val database = ScanDatabase(this.context)

  private val conditions = PhoneConditions(this.context)
  private val listeners = CopyOnWriteArraySet<() -> Unit>()

  @Volatile private var stopRequested: StopReason? = null

  /** Why the last scan in this process ended early, or null. */
  @Volatile var stopReason: StopReason? = null
    private set
  @Volatile var progress: Progress? = null
    private set
  @Volatile var failure: String? = null
    private set

  /** True while the user is looking at the app, so that no notification is needed. */
  @Volatile var isVisible = false

  val mediaAccess get() = library.mediaAccess
  val locationAccess get() = library.locationAccess

  /** So that the next scan reads every file again. Not while a scan runs. */
  fun forgetHashes() {
    check(progress == null) { "A scan is running" }
    database.forgetHashes()
    changed()
  }

  fun counts() = database.counts()

  /** Listeners run on the scanning thread, at most a few times per second. */
  fun addListener(listener: () -> Unit) = listeners.add(listener)
  fun removeListener(listener: () -> Unit) = listeners.remove(listener)
  private fun changed() = listeners.forEach { it() }

  /** Totals of files with a hash, for the notification at the end. */
  fun readyFiles(): Int = database.totals().filter { it["state"] == "hashed" }.sumOf { it["files"] as Int }

  @Synchronized
  fun start(fromScratch: Boolean) {
    if (progress != null) return
    check(library.mediaAccess != Access.NONE) { "No access to photos and videos" }
    stopRequested = null
    stopReason = null
    failure = null
    progress = Progress("listing")
    thread(name = "media-scan", priority = Thread.MIN_PRIORITY + 1) {
      try {
        scan(fromScratch)
      } catch (_: ScanStopped) {
        // What was read so far is saved, and the next scan continues from there.
        stopReason = stopRequested
      } catch (error: Exception) {
        failure = error.message ?: error.javaClass.simpleName
      } finally {
        progress = null
        changed()
      }
    }
    // After the thread, so that the service always finds a running or finished scan.
    ScanService.start(context)
  }

  fun stop(reason: StopReason) {
    stopRequested = reason
  }

  private fun scan(fromScratch: Boolean) {
    changed()
    val scan = database.startScan(partialAccess = library.mediaAccess != Access.FULL)
    if (fromScratch) database.forgetHashes()
    database.replaceList(scan) { add ->
      library.list { media ->
        stopIfRequested()
        add(media)
      }
    }

    val pending = database.pending()
    val bytesTotal = pending.sumOf { it.size }
    var bytesDone = 0L
    var lastUpdate = 0L
    fun report(index: Int, bytes: Long) {
      val now = SystemClock.elapsedRealtime()
      if (now - lastUpdate < UPDATE_INTERVAL_MS) return
      lastUpdate = now
      if (conditions.isBatteryLow) stop(StopReason.LOW_BATTERY)
      while (conditions.isTooHot) {
        progress = Progress("cooling", index, pending.size, bytes, bytesTotal)
        changed()
        Thread.sleep(COOLING_CHECK_MS)
        stopIfRequested()
      }
      progress = Progress("reading", index, pending.size, bytes, bytesTotal)
      changed()
    }

    val buffer = ByteArray(1 shl 20)
    val pace = Pace(testReadSpeed() ?: DEFAULT_READ_SPEED)
    pending.forEachIndexed { index, media ->
      stopIfRequested()
      report(index, bytesDone)
      var read = 0L
      readAndSave(media, buffer, onStart = { read = 0 }) { count ->
        stopIfRequested()
        pace.add(count)
        read += count
        report(index, bytesDone + read)
      }
      bytesDone += media.size
    }
    database.finishScan(scan)
  }

  private fun readAndSave(
    media: PendingMedia,
    buffer: ByteArray,
    onStart: () -> Unit,
    onBytes: (Int) -> Unit,
  ) {
    fun attempt() {
      onStart()
      val read = library.read(media.volume, media.mediaId, media.isVideo, media.mime, buffer, onBytes)
      if (read.content.bytes == 0L) database.saveUnread(media, Unread.EMPTY)
      else database.saveHash(media, read)
    }
    try {
      try {
        attempt()
      } catch (_: ChangedDuringRead) {
        attempt() // Once more (BR-SCAN-05).
      }
    } catch (_: ChangedDuringRead) {
      database.saveUnread(media, Unread.CHANGED_DURING_READ)
    } catch (_: UnsupportedOperationException) {
      database.saveUnread(media, Unread.ORIGINAL_UNAVAILABLE)
    } catch (_: SecurityException) {
      database.saveUnread(media, Unread.PERMISSION_DENIED)
    } catch (_: IOException) {
      database.saveUnread(media, Unread.READ_ERROR)
    }
  }

  /**
   * A lower speed for the emulator tests, which need scans that take a while. Only adb can create
   * this file, in the app's own folder, and it can only make reading slower.
   */
  private fun testReadSpeed(): Long? {
    val file = context.getExternalFilesDir(null)?.resolve("test-read-speed") ?: return null
    if (!file.exists()) return null
    val speed = try {
      file.readText().trim().toLongOrNull()
    } catch (error: java.io.IOException) {
      android.util.Log.w("FileTwin", "Can't read ${file.path}: $error")
      null
    }
    android.util.Log.i("FileTwin", "Test read speed: $speed")
    return speed?.takeIf { it in 1..DEFAULT_READ_SPEED }
  }

  private fun stopIfRequested() {
    if (stopRequested != null) throw ScanStopped()
  }

  fun lastScan() = database.lastScan()
  fun totals() = database.totals()

  /** Creates the report in the app's private cache and returns it. */
  @Synchronized
  fun createReport(appVersion: String): File {
    check(progress == null) { "A scan is running" }
    val scan = checkNotNull(database.lastScan()) { "Nothing has been scanned yet" }
    val folder = File(context.cacheDir, "reports").apply {
      deleteRecursively()
      mkdirs()
    }
    val time = LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyy-MM-dd-HHmm"))
    val model = Build.MODEL.replace(Regex("[^A-Za-z0-9]+"), "-").trim('-')
    val report = File(folder, "FileTwin-$model-$time.filetwin.gz")
    val header = ReportHeader(
      app = "mobile/$appVersion",
      deviceName = "${Build.MANUFACTURER} ${Build.MODEL}",
      scannedAt = Instant.ofEpochMilli(scan.startedAt).toString(),
      scope = database.folders(),
      complete = scan.complete,
      partialAccess = scan.partialAccess,
    )
    database.withRecords { records -> createReportFile(report, header, records) }
    return report
  }

  /** Copies a report to Download/FileTwin, where a computer connected by cable can see it. */
  fun saveToDownloads(report: File): String {
    val resolver = context.contentResolver
    val folder = "${Environment.DIRECTORY_DOWNLOADS}/FileTwin"
    val values = ContentValues().apply {
      put(MediaStore.MediaColumns.DISPLAY_NAME, report.name)
      put(MediaStore.MediaColumns.MIME_TYPE, "application/gzip")
      put(MediaStore.MediaColumns.RELATIVE_PATH, folder)
      put(MediaStore.MediaColumns.IS_PENDING, 1)
    }
    val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
      ?: throw IOException("Android could not create the file")
    try {
      val output = resolver.openOutputStream(uri) ?: throw IOException("Android could not open the file")
      output.use { target -> report.inputStream().use { it.copyTo(target) } }
      resolver.update(uri, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
    } catch (error: Exception) {
      resolver.delete(uri, null, null) // Only the file created above.
      throw error
    }
    return "$folder/${report.name}"
  }

  companion object {
    private const val UPDATE_INTERVAL_MS = 250L
    private const val COOLING_CHECK_MS = 2_000L
    private const val DEFAULT_READ_SPEED = 1_000_000_000L
    @Volatile private var instance: Scanner? = null

    fun get(context: Context): Scanner = instance ?: synchronized(this) {
      instance ?: Scanner(context).also { instance = it }
    }
  }
}
