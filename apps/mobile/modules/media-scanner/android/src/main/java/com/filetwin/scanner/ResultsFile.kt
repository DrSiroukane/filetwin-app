package com.filetwin.scanner

import android.content.Context
import android.net.Uri
import java.io.File
import java.io.FileNotFoundException
import java.io.IOException
import java.io.InputStream
import java.io.InputStreamReader
import java.io.Reader
import java.nio.charset.CodingErrorAction
import java.util.zip.GZIPInputStream

/**
 * Keeps the last results from the computer. A new file is first stored as a candidate, and only
 * replaces the kept one after packages/core has read it completely.
 */
internal class ResultsFile(private val context: Context) {
  private val kept = File(context.filesDir, "results.filetwin.gz")
  private val candidate = File(context.filesDir, "results.candidate")
  private var reader: Reader? = null

  val exists get() = kept.exists()
  val bytes get() = kept.length()

  /** Forgets the computer's results. The file the computer saved stays wherever it is. */
  fun remove() {
    close()
    kept.delete()
    candidate.delete()
  }

  fun importCandidate(uri: Uri) {
    val input = context.contentResolver.openInputStream(uri) ?: throw FileNotFoundException("No file")
    input.use { source -> candidate.outputStream().use { LimitedStream(source, MAX_COMPRESSED).copyTo(it) } }
  }

  fun keepCandidate() {
    close()
    if (!candidate.renameTo(kept)) throw IOException("Could not save the results")
  }

  fun discardCandidate() {
    close()
    candidate.delete()
  }

  fun open(isCandidate: Boolean) {
    close()
    reader = unpackedText((if (isCandidate) candidate else kept).inputStream())
  }

  /** The next piece of text, or null at the end. */
  fun read(): String? {
    val piece = readPiece(checkNotNull(reader) { "Not open" }, PIECE)
    if (piece == null) close()
    return piece
  }

  private fun close() {
    reader?.close()
    reader = null
  }

  private companion object {
    const val PIECE = 1 shl 17
    const val MAX_COMPRESSED = 200L * 1024 * 1024
  }
}

/**
 * Reads up to [size] characters, or one more: an emoji is two characters in Kotlin, and half of one
 * would be damaged on its way to JavaScript.
 */
internal fun readPiece(reader: Reader, size: Int): String? {
  val buffer = CharArray(size)
  val count = reader.read(buffer)
  if (count < 0) return null
  val piece = String(buffer, 0, count)
  return if (piece.last().isHighSurrogate()) piece + reader.read().toChar() else piece
}

/** Refuses text that isn't valid UTF-8, and a small file that unpacks to an enormous one. */
internal fun unpackedText(input: InputStream, maxBytes: Long = 1L shl 30): Reader {
  val unpacked = try {
    GZIPInputStream(input, 1 shl 16)
  } catch (error: IOException) {
    input.close()
    throw error
  }
  val decoder = Charsets.UTF_8.newDecoder()
    .onMalformedInput(CodingErrorAction.REPORT)
    .onUnmappableCharacter(CodingErrorAction.REPORT)
  return InputStreamReader(LimitedStream(unpacked, maxBytes), decoder)
}

private class LimitedStream(private val input: InputStream, private var left: Long) : InputStream() {
  override fun read(): Int = input.read().also { if (it >= 0) count(1) }

  override fun read(target: ByteArray, offset: Int, length: Int): Int =
    input.read(target, offset, length).also { if (it > 0) count(it) }

  private fun count(bytes: Int) {
    left -= bytes
    if (left < 0) throw IOException("The file is too large")
  }

  override fun close() = input.close()
}
