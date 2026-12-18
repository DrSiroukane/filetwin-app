package com.filetwin.scanner

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class AppearanceSettingTest {
  private class MapStore : ValueStore {
    val values = mutableMapOf<String, String>()
    override fun get(key: String) = values[key]
    override fun set(key: String, value: String) {
      values[key] = value
    }
  }

  @Test
  fun startsWithAuto() {
    assertEquals("auto", AppearanceSetting(MapStore()).get())
  }

  @Test
  fun remembersTheChoice() {
    val store = MapStore()
    AppearanceSetting(store).set("dark")
    assertEquals("dark", AppearanceSetting(store).get())
    AppearanceSetting(store).set("auto")
    assertEquals("auto", AppearanceSetting(store).get())
  }

  @Test
  fun refusesAnUnknownChoice() {
    val store = MapStore()
    assertThrows(IllegalArgumentException::class.java) { AppearanceSetting(store).set("blue") }
    assertEquals("auto", AppearanceSetting(store).get())
  }

  @Test
  fun readsAnUnknownSavedValueAsAuto() {
    val store = MapStore().apply { values["appearance"] = "sepia" }
    assertEquals("auto", AppearanceSetting(store).get())
  }
}
