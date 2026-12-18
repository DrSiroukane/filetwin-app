package com.filetwin.scanner

import android.app.Activity
import android.app.LocaleManager
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.IntentSender
import android.net.Uri
import android.os.Build
import android.os.LocaleList
import android.provider.Settings
import android.view.WindowInsets
import android.os.Environment
import android.os.StatFs
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File

class MediaScannerModule : Module() {
  private val scanner: Scanner
    get() = Scanner.get(appContext.reactContext ?: throw Exceptions.ReactContextLost())

  private val results by lazy { ResultsFile(checkNotNull(appContext.reactContext)) }

  private val preferences by lazy { PreferencesStore(checkNotNull(appContext.reactContext)) }
  private val appearance by lazy { AppearanceSetting(preferences) }
  private val viewSettings by lazy { ViewSettings(preferences) }

  private val trash by lazy { MediaTrash(checkNotNull(appContext.reactContext)) }

  /** Waits for the user's answer to Android's question about the trash. */
  private var asking: Promise? = null

  private val onChange: () -> Unit = { sendEvent("change", progress()) }

  override fun definition() = ModuleDefinition {
    Name("MediaScanner")
    Events("change")

    OnCreate { scanner.addListener(onChange) }
    OnDestroy { scanner.removeListener(onChange) }
    OnActivityEntersForeground { scanner.isVisible = true }
    OnActivityEntersBackground { scanner.isVisible = false }

    AsyncFunction("getStatus") { status() }

    AsyncFunction("start") { fromScratch: Boolean -> scanner.start(fromScratch) }

    Function("stop") { scanner.stop(StopReason.USER) }

    AsyncFunction("createReport") { appVersion: String ->
      Uri.fromFile(scanner.createReport(appVersion)).toString()
    }

    AsyncFunction("saveToDownloads") { uri: String ->
      scanner.saveToDownloads(File(checkNotNull(Uri.parse(uri).path)))
    }

    // Results from the computer. JavaScript reads the text, so that packages/core checks it.
    Function("hasResults") { results.exists }
    AsyncFunction("importResults") { uri: String -> results.importCandidate(Uri.parse(uri)) }
    AsyncFunction("openResults") { isCandidate: Boolean -> results.open(isCandidate) }
    AsyncFunction("readResults") { results.read() }
    AsyncFunction("keepResults") { results.keepCandidate() }
    AsyncFunction("discardResults") { results.discardCandidate() }

    // Settings. Clearing only ever touches FileTwin's own data (BR-SAFE-03).
    AsyncFunction("getStorage") { storage() }
    AsyncFunction("forgetHashes") { scanner.forgetHashes() }
    AsyncFunction("removeResults") { results.remove() }
    AsyncFunction("clearTemporaryFiles") { TemporaryFiles.clear(context.cacheDir) }
    Function("getAppInfo") { appInfo() }
    Function("notificationsEnabled") {
      context.getSystemService(NotificationManager::class.java).areNotificationsEnabled()
    }
    Function("openNotificationSettings") {
      context.startActivity(
        Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
          .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      )
    }

    // The language is Android's per-app language, so it also shows in Android's settings.
    Function("getLanguage") { language() }
    Function("setLanguage") { choice: String -> setLanguage(choice) }

    // Synchronous, so the app starts in the right mode.
    Function("getAppearance") { appearance.get() }
    Function("setAppearance") { value: String -> appearance.set(value) }

    // The app draws under Android's navigation bar, so the tabs keep this much space below them.
    Function("getBottomInset") { bottomInset() }

    // Android's trash (BR-SAFE-05). Android asks the user each time, and the answer is true if they
    // allowed it (BR-SAFE-06).
    AsyncFunction("moveToTrash") { volumes: List<String>, ids: List<Long>, videos: List<Boolean>, trashed: Boolean, promise: Promise ->
      ask(trash.trashRequest(itemsOf(volumes, ids, videos), trashed), promise)
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("deleteForever") { volumes: List<String>, ids: List<Long>, videos: List<Boolean>, promise: Promise ->
      ask(trash.deleteRequest(itemsOf(volumes, ids, videos)), promise)
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("getTrash") Coroutine { -> withContext(Dispatchers.IO) { trash.list() } }
    OnActivityResult { _, result ->
      if (result.requestCode != ASK_REQUEST) return@OnActivityResult
      asking?.resolve(result.resultCode == Activity.RESULT_OK)
      asking = null
    }

    // How the results are shown, remembered between visits.
    Function("getViewSetting") { key: String -> viewSettings.get(key) }
    Function("setViewSetting") { key: String, value: String -> viewSettings.set(key, value) }

    OnNewIntent { intent -> appContext.currentActivity?.intent = intent }
    Function("takeSharedFile") { takeSharedFile() }

    AsyncFunction("getOverview") Coroutine { -> withContext(Dispatchers.IO) { overview() } }

    AsyncFunction("getCurrentFiles") Coroutine { -> withContext(Dispatchers.IO) { currentFiles() } }
    AsyncFunction("getThumbnail") Coroutine { volume: String, id: Long, isVideo: Boolean ->
      withContext(Dispatchers.IO) { scanner.library.thumbnail(volume, id, isVideo) }
    }
    Function("showInGallery") { volume: String, id: Long, isVideo: Boolean ->
      scanner.library.show(volume, id, isVideo)
    }
  }

  private val context: Context get() = checkNotNull(appContext.reactContext)

  private fun storage(): Map<String, Any> {
    val database = context.getDatabasePath("scan.db")
    val (files, hashed) = scanner.counts()
    return mapOf(
      "databaseBytes" to (database.length() + File("${database.path}-wal").length()).toDouble(),
      "files" to files.toDouble(),
      "hashed" to hashed.toDouble(),
      "resultsBytes" to results.bytes.toDouble(),
      "temporaryBytes" to TemporaryFiles.size(context.cacheDir).toDouble(),
    )
  }

  private val locales get() = context.getSystemService(LocaleManager::class.java)

  /** "auto" when the user chose none, and the system's languages, first preferred first. */
  private fun language(): Map<String, Any> {
    val chosen = locales.applicationLocales
    val system = locales.systemLocales
    return mapOf(
      "choice" to if (chosen.isEmpty) "auto" else chosen[0].language,
      "system" to (0 until system.size()).map { system[it].toLanguageTag() },
    )
  }

  private fun setLanguage(choice: String) {
    require(choice in LANGUAGES) { "Unknown language: $choice" }
    check(scanner.progress == null) { "A scan is running" }
    locales.applicationLocales =
      if (choice == "auto") LocaleList.getEmptyLocaleList() else LocaleList.forLanguageTags(choice)
  }

  private fun appInfo(): Map<String, Any> {
    val info = context.packageManager.getPackageInfo(context.packageName, 0)
    return mapOf(
      "version" to (info.versionName ?: ""),
      "build" to info.longVersionCode.toDouble(),
      "android" to Build.VERSION.RELEASE,
      "sdk" to Build.VERSION.SDK_INT,
      "device" to "${Build.MANUFACTURER} ${Build.MODEL}",
    )
  }

  /** A file that another app opened or shared with this one. Returned only once. */
  private fun takeSharedFile(): String? {
    val activity = appContext.currentActivity ?: return null
    val intent = activity.intent ?: return null
    val uri = when (intent.action) {
      Intent.ACTION_SEND -> intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
      Intent.ACTION_VIEW -> intent.data
      else -> null
    }
    // Only files. Development builds also start with an address of their own.
    if (uri?.scheme != "content") return null
    activity.intent = Intent(Intent.ACTION_MAIN)
    return uri.toString()
  }

  private fun overview(): Map<String, Any>? {
    if (scanner.mediaAccess == Access.NONE) return null
    val overview = Overview()
    scanner.library.list(overview::add)
    val storage = StatFs(Environment.getExternalStorageDirectory().path)
    val space = mapOf("total" to storage.totalBytes.toDouble(), "free" to storage.availableBytes.toDouble())
    return overview.toMap() + ("storage" to space)
  }

  /** What is on the phone now, as lists of the same length, or null without access. */
  private fun itemsOf(volumes: List<String>, ids: List<Long>, videos: List<Boolean>): List<TrashItem> {
    require(volumes.size == ids.size && ids.size == videos.size && ids.isNotEmpty()) {
      "No files, or lists of different lengths"
    }
    return ids.indices.map { TrashItem(volumes[it], ids[it], videos[it]) }
  }

  private fun ask(request: IntentSender, promise: Promise) {
    val activity = appContext.currentActivity ?: throw Exceptions.MissingActivity()
    if (asking != null) {
      promise.reject("ERR_BUSY", "Android is already asking", null)
      return
    }
    asking = promise
    activity.startIntentSenderForResult(request, ASK_REQUEST, null, 0, 0, 0)
  }

  /** The height of Android's navigation bar, in density-independent pixels. */
  private fun bottomInset(): Double {
    val view = appContext.currentActivity?.window?.decorView ?: return 0.0
    val insets = view.rootWindowInsets ?: return 0.0
    val bottom = insets.getInsets(WindowInsets.Type.navigationBars()).bottom
    return bottom / view.resources.displayMetrics.density.toDouble()
  }

  private fun currentFiles(): Map<String, Any>? {
    if (scanner.mediaAccess == Access.NONE) return null
    val volumes = ArrayList<String>()
    val paths = ArrayList<String>()
    val sizes = ArrayList<Double>()
    val modified = ArrayList<Double>()
    val taken = ArrayList<Double>()
    val ids = ArrayList<Double>()
    val videos = ArrayList<Boolean>()
    scanner.library.list { media ->
      volumes.add(media.volume)
      paths.add(media.path)
      sizes.add(media.size.toDouble())
      modified.add(media.modifiedSeconds.toDouble())
      taken.add(media.takenMs.toDouble())
      ids.add(media.mediaId.toDouble())
      videos.add(media.isVideo)
    }
    return mapOf(
      "volumes" to volumes, "paths" to paths, "sizes" to sizes, "modified" to modified,
      "taken" to taken, "ids" to ids, "videos" to videos,
    )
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
    "stopReason" to scanner.stopReason?.code,
    "totals" to scanner.totals(),
    "lastScan" to scanner.lastScan()?.let {
      mapOf(
        "startedAt" to it.startedAt,
        "complete" to it.complete,
        "partialAccess" to it.partialAccess,
      )
    },
  )

  companion object {
    private const val ASK_REQUEST = 7301
  }
}

private val LANGUAGES = setOf("auto", "en", "fr", "ar")
