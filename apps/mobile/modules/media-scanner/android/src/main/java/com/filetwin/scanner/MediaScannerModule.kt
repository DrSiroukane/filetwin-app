package com.filetwin.scanner

import android.net.Uri
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

class MediaScannerModule : Module() {
  private val scanner: Scanner
    get() = Scanner.get(appContext.reactContext ?: throw Exceptions.ReactContextLost())

  override fun definition() = ModuleDefinition {
    Name("MediaScanner")
    Events("change")

    OnCreate { scanner.onChange = { sendEvent("change", progress()) } }
    OnDestroy { scanner.onChange = null }

    AsyncFunction("getStatus") { status() }

    AsyncFunction("start") { fromScratch: Boolean -> scanner.start(fromScratch) }

    Function("stop") { scanner.stop() }

    AsyncFunction("createReport") { appVersion: String ->
      Uri.fromFile(scanner.createReport(appVersion)).toString()
    }

    AsyncFunction("saveToDownloads") { uri: String ->
      scanner.saveToDownloads(File(checkNotNull(Uri.parse(uri).path)))
    }
  }

  private fun progress(): Map<String, Any?> = mapOf(
    "progress" to scanner.progress?.let {
      mapOf(
        "phase" to it.phase,
        "filesDone" to it.filesDone,
        "filesTotal" to it.filesTotal,
        "bytesDone" to it.bytesDone,
        "bytesTotal" to it.bytesTotal,
      )
    },
  )

  private fun status(): Map<String, Any?> = progress() + mapOf(
    "mediaAccess" to scanner.mediaAccess.name.lowercase(),
    "locationAccess" to scanner.locationAccess,
    "failure" to scanner.failure,
    "totals" to scanner.totals(),
    "lastScan" to scanner.lastScan()?.let {
      mapOf(
        "startedAt" to it.startedAt,
        "complete" to it.complete,
        "partialAccess" to it.partialAccess,
      )
    },
  )
}
