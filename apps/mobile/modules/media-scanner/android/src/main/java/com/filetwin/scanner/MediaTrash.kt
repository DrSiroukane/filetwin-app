package com.filetwin.scanner

import android.content.ContentResolver
import android.content.Context
import android.content.IntentSender
import android.os.Bundle
import android.provider.MediaStore
import android.provider.MediaStore.Files.FileColumns

/** A photo or video, as Android's trash needs it. */
internal class TrashItem(val volume: String, val mediaId: Long, val isVideo: Boolean)

/**
 * Android's trash for photos and videos (BR-SAFE-05). Each change goes through a request that
 * Android shows to the user, who can refuse it (BR-SAFE-06). This class never changes a file
 * itself.
 */
internal class MediaTrash(private val context: Context) {
  private val resolver get() = context.contentResolver

  /** Asks Android to move the files to its trash, or with false to take them out of it. */
  fun trashRequest(items: List<TrashItem>, trashed: Boolean): IntentSender =
    MediaStore.createTrashRequest(resolver, items.map { uriOf(it.volume, it.mediaId, it.isVideo) }, trashed).intentSender

  /** Asks Android to delete the files for ever. */
  fun deleteRequest(items: List<TrashItem>): IntentSender =
    MediaStore.createDeleteRequest(resolver, items.map { uriOf(it.volume, it.mediaId, it.isVideo) }).intentSender

  /** The photos and videos in Android's trash that FileTwin may see, soonest to go first. */
  fun list(): List<Map<String, Any>> {
    val columns = arrayOf(
      FileColumns._ID, FileColumns.VOLUME_NAME, FileColumns.RELATIVE_PATH, FileColumns.DISPLAY_NAME,
      FileColumns.MEDIA_TYPE, FileColumns.SIZE, FileColumns.DATE_EXPIRES,
    )
    val arguments = Bundle().apply {
      putString(
        ContentResolver.QUERY_ARG_SQL_SELECTION,
        "${FileColumns.MEDIA_TYPE} IN (${FileColumns.MEDIA_TYPE_IMAGE}, ${FileColumns.MEDIA_TYPE_VIDEO})",
      )
      putInt(MediaStore.QUERY_ARG_MATCH_TRASHED, MediaStore.MATCH_ONLY)
      putStringArray(ContentResolver.QUERY_ARG_SORT_COLUMNS, arrayOf(FileColumns.DATE_EXPIRES))
    }
    val files = MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL)
    val found = ArrayList<Map<String, Any>>()
    resolver.query(files, columns, arguments, null)?.use {
      while (it.moveToNext()) {
        val name = nameOf(it.getString(3) ?: continue)
        found.add(
          mapOf(
            "id" to it.getLong(0).toDouble(),
            "volume" to it.getString(1),
            "path" to (it.getString(2).orEmpty() + name).trimStart('/'),
            "isVideo" to (it.getInt(4) == FileColumns.MEDIA_TYPE_VIDEO),
            "size" to it.getLong(5).toDouble(),
            // Seconds since 1970.
            "expires" to it.getLong(6).toDouble(),
          ),
        )
      }
    }
    return found
  }

  companion object {
    private val TRASHED = Regex("""^\.trashed-\d+-""")

    /** Android renames a file in its trash, such as ".trashed-1767225600-IMG_1.jpg". */
    fun nameOf(stored: String) = stored.replace(TRASHED, "")
  }
}
