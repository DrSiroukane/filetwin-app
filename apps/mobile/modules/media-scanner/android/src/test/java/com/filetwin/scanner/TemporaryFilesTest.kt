package com.filetwin.scanner

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.nio.file.Files

class TemporaryFilesTest {
  @Test
  fun measuresAndEmptiesOnlyItsFolder() {
    val root = Files.createTempDirectory("filetwin").toFile()
    val cache = root.resolve("cache").apply { mkdirs() }
    cache.resolve("reports").apply { mkdirs() }.resolve("report.gz").writeBytes(ByteArray(300))
    cache.resolve("picked.bin").writeBytes(ByteArray(200))
    val downloads = root.resolve("Download/FileTwin").apply { mkdirs() }
    val saved = downloads.resolve("report.gz").apply { writeBytes(ByteArray(100)) }

    assertEquals(500L, TemporaryFiles.size(cache))
    TemporaryFiles.clear(cache)
    assertEquals(0L, TemporaryFiles.size(cache))
    assertTrue(cache.isDirectory)
    // BR-SAFE-03: a report the user saved is theirs.
    assertTrue(saved.exists())
    root.deleteRecursively()
  }
}
