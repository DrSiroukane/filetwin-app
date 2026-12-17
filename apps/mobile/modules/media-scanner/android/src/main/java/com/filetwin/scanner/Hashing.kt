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

/**
 * Keeps reading below a speed. Data that arrives faster than Android can clean up behind it fills the
 * memory, and Android then closes other apps, or this one.
 */
internal class Pace(
  private val bytesPerSecond: Long = 1_000_000_000,
  private val now: () -> Long = System::nanoTime,
  private val sleep: (Long) -> Unit = Thread::sleep,
) {
  private var since = now()
  private var bytes = 0L

  fun add(count: Int) {
    bytes += count
    if (bytes < CHECK_EVERY) return
    val elapsedMs = (now() - since) / 1_000_000
    val wantedMs = bytes * 1000 / bytesPerSecond
    if (elapsedMs < wantedMs) sleep(wantedMs - elapsedMs)
    since = now()
    bytes = 0
  }

  private companion object {
    const val CHECK_EVERY = 32L * 1024 * 1024
  }
}
