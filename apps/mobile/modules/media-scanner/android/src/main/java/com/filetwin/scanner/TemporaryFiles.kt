package com.filetwin.scanner

import java.io.File

/** The app's cache folder holds only FileTwin's own temporary copies, such as report copies. */
internal object TemporaryFiles {
  fun size(folder: File): Long = folder.walkTopDown().filter { it.isFile }.sumOf { it.length() }

  /** Empties the folder and keeps it. Files outside it, such as reports in Downloads, stay. */
  fun clear(folder: File) {
    folder.listFiles()?.forEach { it.deleteRecursively() }
  }
}
