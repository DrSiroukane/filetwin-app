package com.filetwin.scanner

import java.io.InputStream
import java.security.MessageDigest

internal const val HASH_ALGORITHM = "sha256"

internal class HashedContent(val hash: String, val bytes: Long)

/** Thrown when the user stops the scan, or the process is asked to. */
internal class ScanStopped : Exception()

/** Reads the stream once, in pieces, calling [onBytes] with the size of each piece. */
internal fun sha256(
  input: InputStream,
  buffer: ByteArray = ByteArray(1 shl 20),
  onBytes: (Int) -> Unit = {},
): HashedContent {
  val digest = MessageDigest.getInstance("SHA-256")
  var total = 0L
  while (true) {
    val count = input.read(buffer)
    if (count < 0) break
    digest.update(buffer, 0, count)
    total += count
    onBytes(count)
  }
  return HashedContent(digest.digest().joinToString("") { "%02x".format(it) }, total)
}
