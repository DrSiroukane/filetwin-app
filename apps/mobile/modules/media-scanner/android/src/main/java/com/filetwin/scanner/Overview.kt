package com.filetwin.scanner

import java.time.Instant
import java.time.ZoneId
import java.util.PriorityQueue

/** What takes space, from Android's list of photos and videos. No file is opened. */
internal class Overview(private val zone: ZoneId = ZoneId.systemDefault()) {
  private class Total(var files: Int = 0, var bytes: Long = 0) {
    fun add(size: Long) {
      files++
      bytes += size
    }

    fun toMap() = mapOf("files" to files, "bytes" to bytes.toDouble())
  }

  private val photos = Total()
  private val videos = Total()
  private val folders = HashMap<String, Total>()
  private val years = HashMap<Int, Total>()
  private val largest = PriorityQueue<ListedMedia>(LARGEST + 1, compareBy { it.size })

  fun add(media: ListedMedia) {
    (if (media.isVideo) videos else photos).add(media.size)
    val folder = media.path.substringBeforeLast('/', missingDelimiterValue = "")
    folders.getOrPut(folder) { Total() }.add(media.size)
    years.getOrPut(yearOf(media)) { Total() }.add(media.size)
    largest.add(media)
    if (largest.size > LARGEST) largest.poll()
  }

  /** Cameras without a clock, or files without a date, use the date the file was last changed. */
  private fun yearOf(media: ListedMedia): Int {
    val time = if (media.takenMs > 0) Instant.ofEpochMilli(media.takenMs)
    else Instant.ofEpochSecond(media.modifiedSeconds)
    return time.atZone(zone).year
  }

  fun toMap(): Map<String, Any> {
    return mapOf(
      "photos" to photos.toMap(),
      "videos" to videos.toMap(),
      "folders" to folders.entries.sortedByDescending { it.value.bytes }.take(FOLDERS)
        .map { (folder, total) -> total.toMap() + ("name" to folder) },
      "otherFolders" to folders.size.coerceAtLeast(FOLDERS) - FOLDERS,
      "years" to years.entries.sortedByDescending { it.key }
        .map { (year, total) -> total.toMap() + ("year" to year) },
      "largest" to largest.sortedByDescending { it.size }.map {
        mapOf(
          "volume" to it.volume, "path" to it.path, "size" to it.size.toDouble(),
          "modified" to it.modifiedSeconds.toDouble(), "id" to it.mediaId.toDouble(),
          "isVideo" to it.isVideo,
        )
      },
    )
  }

  private companion object {
    const val LARGEST = 100
    const val FOLDERS = 50
  }
}
