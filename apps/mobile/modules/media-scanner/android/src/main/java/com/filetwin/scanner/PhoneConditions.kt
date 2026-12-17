package com.filetwin.scanner

import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import android.os.PowerManager
import android.os.SystemClock

/** Tells whether the phone can go on with a long scan. Asks Android only every few seconds. */
internal class PhoneConditions(private val context: Context) {
  private val power = context.getSystemService(PowerManager::class.java)
  private var checkedAt = 0L
  private var batteryLow = false

  /** Below 15 % and not charging. */
  val isBatteryLow: Boolean
    get() {
      val now = SystemClock.elapsedRealtime()
      if (checkedAt == 0L || now - checkedAt > CHECK_INTERVAL_MS) {
        checkedAt = now
        batteryLow = readBatteryLow()
      }
      return batteryLow
    }

  /** Android is already slowing the phone down. */
  val isTooHot get() = power.currentThermalStatus >= PowerManager.THERMAL_STATUS_SEVERE

  private fun readBatteryLow(): Boolean {
    // Returns the last known state at once, without registering anything.
    val battery = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED)) ?: return false
    val level = battery.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
    val scale = battery.getIntExtra(BatteryManager.EXTRA_SCALE, -1)
    val pluggedIn = battery.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0
    return !pluggedIn && level >= 0 && scale > 0 && level * 100 / scale < LOW_PERCENT
  }

  private companion object {
    const val CHECK_INTERVAL_MS = 5_000L
    const val LOW_PERCENT = 15
  }
}
