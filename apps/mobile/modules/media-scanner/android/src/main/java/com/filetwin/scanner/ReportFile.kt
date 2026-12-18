package com.filetwin.scanner

import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.io.OutputStream
import java.util.zip.GZIPOutputStream

/** The format is defined in packages/core/src/format.ts. Tests read the output with that code. */
private const val FORMAT_VERSION = "1.1"

internal class ReportHeader(
  val app: String,
  val deviceName: String,
  val scannedAt: String,
  val scope: List<String>,
  val complete: Boolean,
  val partialAccess: Boolean,
)

/** Why a file has no hash. The codes are part of the report format. */
internal enum class Unread(val code: String) {
  ORIGINAL_UNAVAILABLE("original-unavailable"),
  CHANGED_DURING_READ("changed-during-read"),
  PERMISSION_DENIED("permission-denied"),
  READ_ERROR("read-error"),
  EMPTY("empty"),
  NOT_REACHED("not-reached"),
}

internal class MediaRecord(
  val volume: String,
  val path: String,
  val size: Long,
  val modifiedAt: String?,
  val mime: String?,
  val hash: String?,
  val unread: String?,
  val capturedAt: String?,
  /** When a video was recorded, in UTC. */
  val recordedAt: String?,
  val width: Long?,
  val height: Long?,
  val durationMs: Long?,
)

/** Writes a compressed report. The closing record is only written if every file was. */
internal fun writeReport(output: OutputStream, header: ReportHeader, files: Sequence<MediaRecord>) {
  GZIPOutputStream(output, 1 shl 16).bufferedWriter(Charsets.UTF_8).use { writer ->
    fun line(record: JSONObject) {
      writer.write(record.toString())
      writer.write("\n")
    }
    line(
      JSONObject()
        .put("type", "header")
        .put("format", FORMAT_VERSION)
        .put("app", header.app)
        .put("deviceName", header.deviceName)
        .put("scannedAt", header.scannedAt)
        .put("hashAlgorithm", HASH_ALGORITHM)
        .put("scope", JSONArray(header.scope))
        .put("complete", header.complete)
        .put("partialAccess", header.partialAccess),
    )
    var count = 0
    for (file in files) {
      // JSONObject leaves out a field when its value is null.
      line(
        JSONObject()
          .put("type", "file")
          .put("volume", file.volume)
          .put("path", file.path)
          .put("size", file.size)
          .put("modifiedAt", file.modifiedAt)
          .put("mime", file.mime)
          .put("hash", file.hash)
          .put("unread", if (file.hash == null) file.unread ?: Unread.NOT_REACHED.code else null)
          .put("capturedAt", file.capturedAt)
          .put("recordedAt", file.recordedAt)
          .put("width", file.width?.takeIf { it > 0 })
          .put("height", file.height?.takeIf { it > 0 })
          .put("durationMs", file.durationMs?.takeIf { it > 0 }),
      )
      count++
    }
    line(JSONObject().put("type", "end").put("files", count))
  }
}

/** Creates the report under a temporary name, so that a failure never leaves a damaged report. */
internal fun createReportFile(
  report: File,
  header: ReportHeader,
  files: Sequence<MediaRecord>,
  open: (File) -> OutputStream = { it.outputStream() },
) {
  val partial = File(report.parentFile, "report.partial")
  try {
    // Closed here too, because GZIPOutputStream doesn't close its output after a failed write.
    open(partial).use { writeReport(it, header, files) }
    if (!partial.renameTo(report)) throw IOException("Could not name the report")
  } finally {
    partial.delete()
  }
}
