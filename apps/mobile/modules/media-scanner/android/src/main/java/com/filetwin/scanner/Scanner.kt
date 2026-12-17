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
import kotlin.concurrent.thread

internal class Progress(
  val phase: String,
  val filesDone: Int = 0,
  val filesTotal: Int = 0,
  val bytesDone: Long = 0,
  val bytesTotal: Long = 0,
)

/** One per process, so that reloading the JavaScript never starts a second scan. */
internal class Scanner private constructor(context: Context) {
  private val context = context.applicationContext
  private val library = MediaLibrary(this.context)
  private val database = ScanDatabase(this.context)

  @Volatile private var stopRequested = false
  @Volatile var progress: Progress? = null
    private set
  @Volatile var failure: String? = null
    private set

  /** Called from the scanning thread, at most a few times per second. */
  @Volatile var onChange: (() -> Unit)? = null

  val mediaAccess get() = library.mediaAccess
  val locationAccess get() = library.locationAccess

  @Synchronized
  fun start(fromScratch: Boolean) {
    if (progress != null) return
    check(library.mediaAccess != Access.NONE) { "No access to photos and videos" }
    stopRequested = false
    failure = null
    progress = Progress("listing")
    thread(name = "media-scan", priority = Thread.MIN_PRIORITY + 1) {
      try {
        scan(fromScratch)
      } catch (_: ScanStopped) {
        // What was read so far is saved, and the next scan continues from there.
      } catch (error: Exception) {
        failure = error.message ?: error.javaClass.simpleName
      } finally {
        progress = null
        onChange?.invoke()
      }
    }
  }

  fun stop() {
    stopRequested = true
  }

  private fun scan(fromScratch: Boolean) {
    onChange?.invoke()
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
      progress = Progress("reading", index, pending.size, bytes, bytesTotal)
      onChange?.invoke()
    }

    val buffer = ByteArray(1 shl 20)
    pending.forEachIndexed { index, media ->
      stopIfRequested()
      report(index, bytesDone)
      var read = 0L
      readAndSave(media, buffer, onStart = { read = 0 }) { count ->
        stopIfRequested()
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

  private fun stopIfRequested() {
    if (stopRequested) throw ScanStopped()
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
    @Volatile private var instance: Scanner? = null

    fun get(context: Context): Scanner = instance ?: synchronized(this) {
      instance ?: Scanner(context).also { instance = it }
    }
  }
}
