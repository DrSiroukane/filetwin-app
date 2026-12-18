package com.filetwin.scanner

import android.content.Context

/** Where a small value is kept: Android's shared preferences in the app, a map in tests. */
interface ValueStore {
  fun get(key: String): String?
  fun set(key: String, value: String)
}

/** Light, dark, or auto to follow Android (BR-UI-01). Read before the first screen is drawn. */
class AppearanceSetting(private val store: ValueStore) {
  fun get(): String = store.get(KEY)?.takeIf { it in CHOICES } ?: AUTO

  fun set(value: String) {
    require(value in CHOICES) { "Unknown appearance: $value" }
    store.set(KEY, value)
  }

  companion object {
    const val AUTO = "auto"
    val CHOICES = setOf(AUTO, "light", "dark")
    private const val KEY = "appearance"
  }
}

class PreferencesStore(context: Context) : ValueStore {
  private val preferences = context.getSharedPreferences("filetwin", Context.MODE_PRIVATE)

  override fun get(key: String): String? = preferences.getString(key, null)

  // Saved at once, so that a choice made just before the app is closed is kept.
  override fun set(key: String, value: String) {
    preferences.edit().putString(key, value).commit()
  }
}
