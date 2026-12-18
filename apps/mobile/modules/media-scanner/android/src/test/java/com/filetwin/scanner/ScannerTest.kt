package com.filetwin.scanner

import org.json.JSONArray
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Test
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FilterOutputStream
import java.io.IOException
import java.io.InputStream
import java.util.zip.GZIPOutputStream

class ScannerTest {
  private val fixtures = File(System.getProperty("fixtures")!!)
  private val output = File(System.getProperty("output")!!).apply { mkdirs() }

  @Test
  fun hashesMatchTheSharedData() {
    val hashes = JSONArray(File(fixtures, "hashes.json").readText())
    assertEquals(true, hashes.length() > 0)
    for (i in 0 until hashes.length()) {
      val case = hashes.getJSONObject(i)
      val bytes = case.getString("text").repeat(case.getInt("times")).toByteArray()
      var counted = 0L
      val result = sha256(bytes.inputStream()) { counted += it }
      assertEquals(case.getString("name"), case.getString("sha256"), result.hash)
      assertEquals(bytes.size.toLong(), result.bytes)
      assertEquals(bytes.size.toLong(), counted)
    }
  }

  @Test
  fun hashDoesNotDependOnHowManyBytesArriveAtOnce() {
    val bytes = ByteArray(10_000) { it.toByte() }
    val slow = object : InputStream() {
      private var at = 0
      override fun read() = if (at < bytes.size) bytes[at++].toInt() and 0xff else -1
      override fun read(target: ByteArray, offset: Int, length: Int) =
        super.read(target, offset, minOf(length, 7))
    }
    assertEquals(sha256(bytes.inputStream()).hash, sha256(slow).hash)
  }

  @Test
  fun readingIsSlowedDownOnlyWhenTooFast() {
    val piece = 1_000_000
    /** Reads 1 GB, with each MB taking this long, and returns the total time in ms. */
    fun timeFor(microsecondsPerPiece: Long): Long {
      var clock = 0L
      val pace = Pace(1_000_000_000, now = { clock }, sleep = { clock += it * 1_000_000 })
      repeat(1000) {
        clock += microsecondsPerPiece * 1000
        pace.add(piece)
      }
      return clock / 1_000_000
    }
    assertEquals(1000.0, timeFor(100).toDouble(), 30.0)
    assertEquals(5000, timeFor(5000))
  }

  @Test
  fun overviewAddsUp() {
    fun media(path: String, size: Long, isVideo: Boolean, taken: String?, modified: String) = ListedMedia(
      "external_primary", size, path, isVideo, size, java.time.Instant.parse(modified).epochSecond,
      null, 0, 0, 0, taken?.let { java.time.Instant.parse(it).toEpochMilli() } ?: 0,
    )
    val overview = Overview(java.time.ZoneOffset.ofHours(1))
    val files = listOf(
      media("DCIM/Camera/a.jpg", 300, false, "2025-12-31T23:30:00Z", "2026-03-01T00:00:00Z"),
      media("DCIM/Camera/b.mp4", 5000, true, null, "2024-06-01T00:00:00Z"),
      media("Pictures/WhatsApp/c.jpg", 20, false, "2023-01-01T00:00:00Z", "2026-01-01T00:00:00Z"),
      media("top.jpg", 1, false, null, "2024-01-01T00:00:00Z"),
    ) + (1L..120L).map { media("Other/$it.jpg", it, false, null, "2020-01-01T00:00:00Z") }
    files.forEach(overview::add)
    val map = overview.toMap()

    @Suppress("UNCHECKED_CAST")
    fun list(key: String) = map[key] as List<Map<String, Any>>
    assertEquals(mapOf("files" to 1, "bytes" to 5000.0), map["videos"])
    assertEquals(123, (map["photos"] as Map<*, *>)["files"])
    // Local time: 23:30 UTC on 31 December is already 2026 at UTC+1.
    assertEquals(listOf(2026, 2024, 2023, 2020), list("years").map { it["year"] })
    assertEquals(files.sumOf { it.size }.toDouble(), list("years").sumOf { it["bytes"] as Double }, 0.0)
    assertEquals(listOf("Other", "DCIM/Camera", "Pictures/WhatsApp", ""), list("folders").map { it["name"] })
    assertEquals(100, list("largest").size)
    assertEquals(listOf(5000.0, 300.0, 120.0), list("largest").take(3).map { it["size"] })
  }

  @Test
  fun exifDates() {
    assertEquals("2026-05-02T10:11:12", exifDateToIso("2026:05:02 10:11:12"))
    assertNull(exifDateToIso("0000:00:00 00:00:00"))
    assertNull(exifDateToIso("    :  :     :  :  "))
    assertNull(exifDateToIso("2026:13:45 10:11:12"))
  }

  @Test
  fun aFullPhoneLeavesNoReport() {
    val folder = File(output, "full").apply { deleteRecursively(); mkdirs() }
    val header = ReportHeader("mobile/test", "Test phone", "2026-12-17T18:00:00Z", listOf("DCIM"), true, false)
    val files = generateSequence(0) { it + 1 }.take(50_000).map {
      MediaRecord("v", "$it.jpg", 1, null, null, sha256("$it".byteInputStream()).hash, null, null, null, 0, 0, 0)
    }
    val error = assertThrows(IOException::class.java) {
      createReportFile(File(folder, "a.filetwin.gz"), header, files) { file ->
        object : FilterOutputStream(file.outputStream()) {
          private var space = 100_000
          override fun write(bytes: ByteArray, offset: Int, length: Int) {
            space -= length
            if (space < 0) throw IOException("No space left on device")
            out.write(bytes, offset, length)
          }
        }
      }
    }
    assertEquals("No space left on device", error.message)
    assertEquals(emptyList<String>(), folder.list()!!.toList())
  }

  private fun compressed(bytes: ByteArray) = ByteArrayOutputStream()
    .also { output -> GZIPOutputStream(output).use { it.write(bytes) } }.toByteArray().inputStream()

  @Test
  fun textIsNeverSplitInsideAnEmoji() {
    val text = "😀é😀ص\n".repeat(50)
    for (size in 1..9) {
      val reader = unpackedText(compressed(text.toByteArray()))
      val pieces = generateSequence { readPiece(reader, size) }.toList()
      assertEquals(text, pieces.joinToString(""))
      assertEquals(emptyList<String>(), pieces.filter { it.last().isHighSurrogate() || it.first().isLowSurrogate() })
    }
  }

  @Test
  fun badTextIsRefused() {
    assertThrows(IOException::class.java) { unpackedText("not compressed".byteInputStream()) }
    assertThrows(IOException::class.java) { unpackedText(compressed(byteArrayOf(-1, -2, -3))).readText() }
    val large = compressed(ByteArray(5_000_000))
    assertThrows(IOException::class.java) { unpackedText(large, maxBytes = 1_000_000).readText() }
  }

  /** apps/mobile/test/kotlin-report.test.ts reads this file with packages/core. */
  @Test
  fun writesReportForCoreToRead() {
    val header = ReportHeader("mobile/test", "Test phone", "2026-12-17T18:00:00Z", listOf("DCIM"), true, false)
    fun record(path: String, hash: String?, unread: String?, size: Long = 10) = MediaRecord(
      "external_primary", path, size, "2026-05-02T10:11:12Z", "image/jpeg", hash, unread,
      "2026-05-02T10:11:12.345", null, 4000, 3000, 0,
    )
    val files = sequenceOf(
      record("DCIM/été صورة 😀.jpg", "a".repeat(64), null, size = 5_000_000_000),
      record("DCIM/line\nbreak \"quote\" \\ </script>.jpg", "b".repeat(64), null),
      record("DCIM/unread.jpg", null, Unread.READ_ERROR.code),
      record("DCIM/not-reached.jpg", null, null),
      MediaRecord("sd-1", "a.mp4", 0, null, null, null, Unread.EMPTY.code, null, "2026-05-02T09:11:12Z", 0, 0, 0),
    )
    File(output, "kotlin.filetwin.gz").outputStream().use { writeReport(it, header, files) }
  }
}
