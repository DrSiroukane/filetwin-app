package com.filetwin.scanner

/** How the results are shown. Only known settings and values are kept. */
class ViewSettings(private val store: ValueStore) {
  fun get(key: String): String? = store.get(key)?.takeIf { it in choicesOf(key) }

  fun set(key: String, value: String) {
    require(value in choicesOf(key)) { "Unknown value for $key: $value" }
    store.set(key, value)
  }

  private fun choicesOf(key: String) =
    CHOICES[key] ?: throw IllegalArgumentException("Unknown setting: $key")

  companion object {
    val CHOICES = mapOf(
      "resultsView" to setOf("grid", "list", "details", "folders"),
      "resultsSort" to setOf("size", "name", "date", "folder"),
    )
  }
}
