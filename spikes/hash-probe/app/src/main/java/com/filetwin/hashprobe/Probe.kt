package com.filetwin.hashprobe

import android.content.ContentResolver
import android.content.ContentUris
import android.net.Uri
import android.os.Bundle
import android.os.SystemClock
import android.provider.MediaStore
import android.provider.MediaStore.Files.FileColumns
import org.json.JSONObject
import java.io.File
import java.io.FileNotFoundException
import java.io.InputStream
import java.security.MessageDigest

/** Reads each file in several ways and reports the hash that each way gives. Never writes to media. */
class Probe(private val resolver: ContentResolver) {

    fun run(paths: Set<String>, onResult: (JSONObject) -> Unit) {
        val columns = arrayOf(
            FileColumns._ID, FileColumns.DATA, FileColumns.DISPLAY_NAME, FileColumns.SIZE,
            FileColumns.MIME_TYPE, FileColumns.MEDIA_TYPE, FileColumns.OWNER_PACKAGE_NAME,
        )
        val media = "${FileColumns.MEDIA_TYPE} IN (${FileColumns.MEDIA_TYPE_IMAGE}, ${FileColumns.MEDIA_TYPE_VIDEO})"
        val files = MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL)
        resolver.query(files, columns, media, null, FileColumns.DATA)?.use { cursor ->
            while (cursor.moveToNext()) {
                val path = cursor.getString(1)
                if (path !in paths) continue
                val isVideo = cursor.getInt(5) == FileColumns.MEDIA_TYPE_VIDEO
                val collection =
                    if (isVideo) MediaStore.Video.Media.EXTERNAL_CONTENT_URI
                    else MediaStore.Images.Media.EXTERNAL_CONTENT_URI
                val uri = ContentUris.withAppendedId(collection, cursor.getLong(0))
                val mime = cursor.getString(4)
                onResult(
                    JSONObject()
                        .put("path", path)
                        .put("name", cursor.getString(2))
                        .put("size", cursor.getLong(3))
                        .put("mime", mime)
                        .put("owner", cursor.getString(6) ?: JSONObject.NULL)
                        .put("reads", readAll(uri, path, mime)),
                )
            }
        }
    }

    private fun readAll(uri: Uri, path: String, mime: String) = JSONObject()
        .put("uri", hash { resolver.openInputStream(uri) })
        .put("uri-original", hash { resolver.openInputStream(MediaStore.setRequireOriginal(uri)) })
        .put("uri-original-format", hash { openOriginalFormat(MediaStore.setRequireOriginal(uri), mime) })
        .put("path", hash { File(path).inputStream() })

    /** Asks for both the unredacted file and the format it was recorded in. */
    private fun openOriginalFormat(uri: Uri, mime: String): InputStream? {
        val options = Bundle().apply { putBoolean(MediaStore.EXTRA_ACCEPT_ORIGINAL_MEDIA_FORMAT, true) }
        return resolver.openTypedAssetFileDescriptor(uri, mime, options)?.createInputStream()
    }

    private fun hash(open: () -> InputStream?): JSONObject {
        val started = SystemClock.elapsedRealtime()
        return try {
            val digest = MessageDigest.getInstance("SHA-256")
            var bytes = 0L
            (open() ?: throw FileNotFoundException("The provider returned nothing")).use { input ->
                val buffer = ByteArray(1 shl 20)
                while (true) {
                    val count = input.read(buffer)
                    if (count < 0) break
                    digest.update(buffer, 0, count)
                    bytes += count
                }
            }
            JSONObject()
                .put("sha256", digest.digest().joinToString("") { "%02x".format(it) })
                .put("bytes", bytes)
                .put("ms", SystemClock.elapsedRealtime() - started)
        } catch (error: Exception) {
            JSONObject().put("error", "${error.javaClass.simpleName}: ${error.message}")
        }
    }
}
