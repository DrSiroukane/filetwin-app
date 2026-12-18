package com.filetwin.scanner

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Test

class ViewSettingsTest {
  private class MapStore : ValueStore {
    val values = mutableMapOf<String, String>()
    override fun get(key: String) = values[key]
    override fun set(key: String, value: String) {
      values[key] = value
    }
  }

  @Test
  fun remembersTheViewAndTheSort() {
    val store = MapStore()
    ViewSettings(store).set("resultsView", "grid")
    ViewSettings(store).set("resultsSort", "date")
    assertEquals("grid", ViewSettings(store).get("resultsView"))
    assertEquals("date", ViewSettings(store).get("resultsSort"))
  }

  @Test
  fun hasNothingAtFirst() {
    assertNull(ViewSettings(MapStore()).get("resultsView"))
  }

  @Test
  fun refusesUnknownSettingsAndValues() {
    val store = MapStore()
    assertThrows(IllegalArgumentException::class.java) { ViewSettings(store).set("resultsView", "tiles") }
    assertThrows(IllegalArgumentException::class.java) { ViewSettings(store).set("appearance", "dark") }
    assertNull(ViewSettings(store).get("resultsView"))
  }

  @Test
  fun ignoresAnUnknownSavedValue() {
    val store = MapStore().apply { values["resultsSort"] = "colour" }
    assertNull(ViewSettings(store).get("resultsSort"))
  }
}
