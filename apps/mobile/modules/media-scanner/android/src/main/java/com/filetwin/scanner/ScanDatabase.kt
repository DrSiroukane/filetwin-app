package com.filetwin.scanner

import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import java.time.Instant

internal class PendingMedia(
  val volume: String,
  val path: String,
  val mediaId: Long,
  val isVideo: Boolean,
  val mime: String?,
  val size: Long,
)

internal class LastScan(val startedAt: Long, val complete: Boolean, val partialAccess: Boolean)

/**
 * Remembers hashes between scans. A row without a hash and without a reason is still to be read,
 * which is how a stopped scan continues.
 */
internal class ScanDatabase(context: Context) : SQLiteOpenHelper(context, "scan.db", null, 2) {
  init {
    setWriteAheadLoggingEnabled(true)
  }

  override fun onCreate(db: SQLiteDatabase) {
    db.execSQL(
      """CREATE TABLE media (
        volume TEXT NOT NULL, path TEXT NOT NULL, media_id INTEGER NOT NULL,
        is_video INTEGER NOT NULL, listed_size INTEGER NOT NULL, size INTEGER NOT NULL,
        modified INTEGER NOT NULL, mime TEXT, width INTEGER, height INTEGER, duration_ms INTEGER,
        captured_at TEXT, hash TEXT, unread TEXT, scan INTEGER NOT NULL, taken_ms INTEGER,
        PRIMARY KEY (volume, path)
      ) WITHOUT ROWID""",
    )
    db.execSQL(
      """CREATE TABLE scan (
        id INTEGER PRIMARY KEY AUTOINCREMENT, started_at INTEGER NOT NULL,
        complete INTEGER NOT NULL, partial_access INTEGER NOT NULL
      )""",
    )
  }

  override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
    // Version 2: when a video was recorded, from Android's list. The next scan fills it in.
    if (oldVersion < 2) db.execSQL("ALTER TABLE media ADD COLUMN taken_ms INTEGER")
  }

  fun startScan(partialAccess: Boolean): Long = writableDatabase.insertOrThrow(
    "scan", null,
    ContentValues().apply {
      put("started_at", System.currentTimeMillis())
      put("complete", 0)
      put("partial_access", if (partialAccess) 1 else 0)
    },
  )

  fun finishScan(scan: Long) {
    writableDatabase.execSQL("UPDATE scan SET complete = 1 WHERE id = ?", arrayOf(scan))
  }

  fun forgetHashes() = writableDatabase.execSQL("UPDATE media SET hash = NULL")

  /** Photos and videos listed, and those of them read. */
  fun counts(): Pair<Long, Long> =
    readableDatabase.rawQuery("SELECT count(*), count(hash) FROM media", null).use {
      it.moveToFirst()
      it.getLong(0) to it.getLong(1)
    }

  /** Replaces the list, keeping the hash of each file that looks unchanged (BR-SCAN-04). */
  fun replaceList(scan: Long, list: ((ListedMedia) -> Unit) -> Unit) {
    val db = writableDatabase
    db.beginTransactionNonExclusive()
    try {
      val insert = db.compileStatement(
        """INSERT INTO media (volume, path, media_id, is_video, listed_size, size, modified, mime,
            width, height, duration_ms, scan, taken_ms)
          VALUES (?1, ?2, ?3, ?4, ?5, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
          ON CONFLICT (volume, path) DO UPDATE SET
            hash = CASE WHEN listed_size = ?5 AND modified = ?6 THEN hash END,
            captured_at = CASE WHEN listed_size = ?5 AND modified = ?6 THEN captured_at END,
            size = CASE WHEN listed_size = ?5 AND modified = ?6 AND hash IS NOT NULL THEN size ELSE ?5 END,
            unread = NULL, media_id = ?3, is_video = ?4, listed_size = ?5, modified = ?6, mime = ?7,
            width = ?8, height = ?9, duration_ms = ?10, scan = ?11, taken_ms = ?12""",
      )
      list { media ->
        insert.clearBindings()
        insert.bindString(1, media.volume)
        insert.bindString(2, media.path)
        insert.bindLong(3, media.mediaId)
        insert.bindLong(4, if (media.isVideo) 1 else 0)
        insert.bindLong(5, media.size)
        insert.bindLong(6, media.modifiedSeconds)
        media.mime?.let { insert.bindString(7, it) }
        insert.bindLong(8, media.width)
        insert.bindLong(9, media.height)
        insert.bindLong(10, media.durationMs)
        insert.bindLong(11, scan)
        insert.bindLong(12, media.takenMs)
        insert.executeInsert()
      }
      db.execSQL("DELETE FROM media WHERE scan <> ?", arrayOf(scan))
      db.setTransactionSuccessful()
    } finally {
      db.endTransaction()
    }
  }

  /** Files still to be read, in a list so that rows can be updated while going through it. */
  fun pending(): List<PendingMedia> = readableDatabase.rawQuery(
    """SELECT volume, path, media_id, is_video, mime, size FROM media
      WHERE hash IS NULL AND unread IS NULL ORDER BY volume, path""",
    null,
  ).use { row ->
    buildList(row.count) {
      while (row.moveToNext()) {
        add(
          PendingMedia(
            row.getString(0), row.getString(1), row.getLong(2), row.getInt(3) == 1,
            row.getString(4), row.getLong(5),
          ),
        )
      }
    }
  }

  fun saveHash(media: PendingMedia, read: ReadMedia) = writableDatabase.execSQL(
    "UPDATE media SET hash = ?, size = ?, captured_at = ? WHERE volume = ? AND path = ?",
    arrayOf<Any?>(read.content.hash, read.content.bytes, read.capturedAt, media.volume, media.path),
  )

  fun saveUnread(media: PendingMedia, reason: Unread) = writableDatabase.execSQL(
    "UPDATE media SET unread = ? WHERE volume = ? AND path = ?",
    arrayOf(reason.code, media.volume, media.path),
  )

  fun lastScan(): LastScan? = readableDatabase.rawQuery(
    "SELECT started_at, complete, partial_access FROM scan ORDER BY id DESC LIMIT 1", null,
  ).use { if (it.moveToFirst()) LastScan(it.getLong(0), it.getInt(1) == 1, it.getInt(2) == 1) else null }

  /** Files and bytes for each kind of media and state: "hashed", "pending" or the unread reason. */
  fun totals(): List<Map<String, Any>> = readableDatabase.rawQuery(
    """SELECT is_video, CASE WHEN hash IS NOT NULL THEN 'hashed' ELSE coalesce(unread, 'pending') END,
      count(*), sum(size) FROM media GROUP BY 1, 2""",
    null,
  ).use { row ->
    buildList {
      while (row.moveToNext()) {
        add(
          mapOf(
            "kind" to if (row.getInt(0) == 1) "video" else "photo",
            "state" to row.getString(1),
            "files" to row.getInt(2),
            "bytes" to row.getLong(3),
          ),
        )
      }
    }
  }

  /** Top-level folders that contain photos or videos, such as DCIM and Pictures. */
  fun folders(): List<String> = readableDatabase.rawQuery(
    """SELECT DISTINCT CASE instr(path, '/') WHEN 0 THEN '/' ELSE substr(path, 1, instr(path, '/') - 1) END
      FROM media ORDER BY 1""",
    null,
  ).use { row -> buildList { while (row.moveToNext()) add(row.getString(0)) } }

  fun <T> withRecords(block: (Sequence<MediaRecord>) -> T): T = readableDatabase.rawQuery(
    """SELECT volume, path, size, modified, mime, hash, unread, captured_at, width, height, duration_ms,
        is_video, taken_ms
      FROM media ORDER BY volume, path""",
    null,
  ).use { row ->
    block(generateSequence { if (row.moveToNext()) row.toRecord() else null })
  }

  private fun Cursor.toRecord() = MediaRecord(
    volume = getString(0),
    path = getString(1),
    size = getLong(2),
    modifiedAt = getLong(3).takeIf { it > 0 }?.let { Instant.ofEpochSecond(it).toString() },
    mime = getString(4),
    hash = getString(5),
    unread = getString(6),
    capturedAt = getString(7),
    width = getLong(8),
    height = getLong(9),
    durationMs = getLong(10),
    // For photos, Android guesses this from a local time, so only videos use it.
    recordedAt = if (getInt(11) == 1 && getLong(12) > 0) Instant.ofEpochMilli(getLong(12)).toString() else null,
  )
}
