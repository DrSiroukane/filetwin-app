package com.filetwin.scanner

import android.Manifest.permission.ACCESS_MEDIA_LOCATION
import android.Manifest.permission.READ_MEDIA_IMAGES
import android.Manifest.permission.READ_MEDIA_VIDEO
import android.Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED
import android.content.ContentUris
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.media.ExifInterface
import android.net.Uri
import android.os.Bundle
import android.os.ParcelFileDescriptor
import android.provider.MediaStore
import android.provider.MediaStore.Files.FileColumns
import android.system.Os
import android.system.OsConstants
import android.util.Base64
import android.util.Size
import java.io.ByteArrayOutputStream
import java.io.FileInputStream
import java.io.FileNotFoundException
import java.io.IOException

internal enum class Access { FULL, PARTIAL, NONE }

/** The address of one photo or video, for Android. */
internal fun uriOf(volume: String, mediaId: Long, isVideo: Boolean): Uri = ContentUris.withAppendedId(
  if (isVideo) MediaStore.Video.Media.getContentUri(volume)
  else MediaStore.Images.Media.getContentUri(volume),
  mediaId,
)

/** One photo or video as listed by Android, without opening it. */
internal class ListedMedia(
  val volume: String,
  val mediaId: Long,
  val path: String,
  val isVideo: Boolean,
  val size: Long,
  val modifiedSeconds: Long,
  val mime: String?,
  val width: Long,
  val height: Long,
  val durationMs: Long,
  /** When the photo or video was taken, in ms, or 0 if Android doesn't know. */
  val takenMs: Long,
)

internal class ReadMedia(val content: HashedContent, val capturedAt: String?)

/** Android changed the file while it was being read, so its hash means nothing. */
internal class ChangedDuringRead : Exception()

/** Reads the phone's photos and videos. Nothing here can change a file (BR-SAFE-03). */
internal class MediaLibrary(private val context: Context) {
  private val resolver get() = context.contentResolver

  private fun granted(permission: String) =
    context.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED

  val mediaAccess: Access
    get() {
      val images = granted(READ_MEDIA_IMAGES)
      val videos = granted(READ_MEDIA_VIDEO)
      return when {
        images && videos -> Access.FULL
        images || videos || granted(READ_MEDIA_VISUAL_USER_SELECTED) -> Access.PARTIAL
        else -> Access.NONE
      }
    }

  val locationAccess get() = granted(ACCESS_MEDIA_LOCATION)

  fun list(onMedia: (ListedMedia) -> Unit) {
    val columns = arrayOf(
      FileColumns._ID, FileColumns.VOLUME_NAME, FileColumns.RELATIVE_PATH, FileColumns.DISPLAY_NAME,
      FileColumns.MEDIA_TYPE, FileColumns.SIZE, FileColumns.DATE_MODIFIED, FileColumns.MIME_TYPE,
      FileColumns.WIDTH, FileColumns.HEIGHT, FileColumns.DURATION, MediaStore.MediaColumns.DATE_TAKEN,
    )
    val photosAndVideos =
      "${FileColumns.MEDIA_TYPE} IN (${FileColumns.MEDIA_TYPE_IMAGE}, ${FileColumns.MEDIA_TYPE_VIDEO})"
    val files = MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL)
    val cursor = resolver.query(files, columns, photosAndVideos, null, null)
      ?: throw IllegalStateException("Android did not return the list of photos and videos")
    cursor.use {
      while (it.moveToNext()) {
        val name = it.getString(3) ?: continue
        onMedia(
          ListedMedia(
            volume = it.getString(1),
            mediaId = it.getLong(0),
            path = (it.getString(2).orEmpty() + name).trimStart('/'),
            isVideo = it.getInt(4) == FileColumns.MEDIA_TYPE_VIDEO,
            size = it.getLong(5),
            modifiedSeconds = it.getLong(6),
            mime = it.getString(7),
            width = it.getLong(8),
            height = it.getLong(9),
            durationMs = it.getLong(10),
            takenMs = it.getLong(11),
          ),
        )
      }
    }
  }


  /** A small picture as a data address, or null if Android can't make one. */
  fun thumbnail(volume: String, mediaId: Long, isVideo: Boolean): String? = try {
    val bitmap = resolver.loadThumbnail(uriOf(volume, mediaId, isVideo), Size(THUMBNAIL, THUMBNAIL), null)
    val bytes = ByteArrayOutputStream()
    bitmap.compress(Bitmap.CompressFormat.JPEG, 75, bytes)
    bitmap.recycle()
    "data:image/jpeg;base64," + Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP)
  } catch (_: IOException) {
    null
  }

  /** Opens a photo or video in the user's own gallery app. */
  fun show(volume: String, mediaId: Long, isVideo: Boolean) {
    val intent = Intent(Intent.ACTION_VIEW)
      .setDataAndType(uriOf(volume, mediaId, isVideo), if (isVideo) "video/*" else "image/*")
      .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
    context.startActivity(intent)
  }

  /**
   * Hashes the original bytes (BR-SCAN-02). Throws UnsupportedOperationException if Android won't
   * give them, which happens without the location permission.
   */
  fun read(
    volume: String,
    mediaId: Long,
    isVideo: Boolean,
    mime: String?,
    buffer: ByteArray,
    onBytes: (Int) -> Unit,
  ): ReadMedia {
    val uri = MediaStore.setRequireOriginal(uriOf(volume, mediaId, isVideo))
    openOriginal(uri, mime).use { file ->
      val before = Os.fstat(file.fileDescriptor)
      val content = sha256(FileInputStream(file.fileDescriptor), buffer, onBytes)
      val after = Os.fstat(file.fileDescriptor)
      val changed = content.bytes != before.st_size || after.st_size != before.st_size ||
        after.st_mtime != before.st_mtime
      if (changed) throw ChangedDuringRead()
      return ReadMedia(content, if (isVideo) null else capturedAt(file))
    }
  }

  /** Also asks Android not to convert the video to another format. */
  private fun openOriginal(uri: Uri, mime: String?): ParcelFileDescriptor {
    val options = Bundle().apply { putBoolean(MediaStore.EXTRA_ACCEPT_ORIGINAL_MEDIA_FORMAT, true) }
    return resolver.openTypedAssetFileDescriptor(uri, mime ?: "*/*", options)?.parcelFileDescriptor
      ?: throw FileNotFoundException("Android returned no file")
  }

  /**
   * The camera's local time, such as 2026-05-02T10:11:12.345, if the photo has one. The milliseconds
   * tell photos of a burst apart, for probable matches.
   */
  private fun capturedAt(file: ParcelFileDescriptor): String? = try {
    Os.lseek(file.fileDescriptor, 0, OsConstants.SEEK_SET)
    val exif = ExifInterface(file.fileDescriptor)
    val time = exif.getAttribute(ExifInterface.TAG_DATETIME_ORIGINAL)?.let(::exifDateToIso)
    val fraction = exif.getAttribute(ExifInterface.TAG_SUBSEC_TIME_ORIGINAL)?.trim()
      ?.takeIf { it.matches(Regex("\\d{1,9}")) }
    if (time != null && fraction != null) "$time.$fraction" else time
  } catch (_: Exception) {
    null // The date is only a hint, and many images have none.
  }

  private companion object {
    const val THUMBNAIL = 320
  }
}

/** Converts "2026:05:02 10:11:12". Cameras without a clock write zeros or spaces. */
internal fun exifDateToIso(value: String): String? {
  val parts = Regex("""(\d{4})[:\-](\d{2})[:\-](\d{2})[ T](\d{2}):(\d{2}):(\d{2})""")
    .matchEntire(value.trim())?.groupValues ?: return null
  val iso = "${parts[1]}-${parts[2]}-${parts[3]}T${parts[4]}:${parts[5]}:${parts[6]}"
  return try {
    java.time.LocalDateTime.parse(iso)
    iso
  } catch (_: java.time.format.DateTimeParseException) {
    null
  }
}
