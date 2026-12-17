package com.filetwin.hashprobe

import android.Manifest.permission.ACCESS_MEDIA_LOCATION
import android.Manifest.permission.READ_MEDIA_IMAGES
import android.Manifest.permission.READ_MEDIA_VIDEO
import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.io.File
import kotlin.concurrent.thread

/**
 * Normally driven by run.mjs, which passes a "label" extra and reads files/<label>.jsonl.
 * The button is only for asking for access by hand.
 */
class MainActivity : Activity() {
    private lateinit var log: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        log = TextView(this).apply { text = "Waiting for run.mjs\n" }
        val column = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            fitsSystemWindows = true
            addView(Button(this@MainActivity).apply {
                text = "Ask for access"
                setOnClickListener {
                    requestPermissions(
                        arrayOf(READ_MEDIA_IMAGES, READ_MEDIA_VIDEO, ACCESS_MEDIA_LOCATION), 1,
                    )
                }
            })
            addView(log)
        }
        setContentView(ScrollView(this).apply { addView(column) })
        runProbe(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        runProbe(intent)
    }

    private fun runProbe(intent: Intent) {
        val label = intent.getStringExtra("label") ?: return
        require(label.matches(Regex("[a-z-]+")))
        val paths = File(filesDir, "paths.txt").takeIf { it.exists() }?.readLines()
            ?.filter { it.isNotBlank() }?.toSet().orEmpty()
        thread {
            val partial = File(filesDir, "$label.partial")
            partial.bufferedWriter().use { out ->
                Probe(contentResolver).run(paths) { result ->
                    out.appendLine(result.toString())
                    runOnUiThread { log.append("${result.getString("name")}\n") }
                }
            }
            // Renamed only when finished, so run.mjs never reads half a file.
            partial.renameTo(File(filesDir, "$label.jsonl"))
            runOnUiThread { log.append("Finished: $label\n") }
        }
    }
}
