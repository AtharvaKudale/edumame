package com.edumame.app

import android.content.pm.ApplicationInfo
import android.os.Bundle
import android.view.WindowManager.LayoutParams
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // No screenshots and no screen recording. Builds for development allow them, for tests.
        val isForDevelopment = applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0
        if (!isForDevelopment) window.addFlags(LayoutParams.FLAG_SECURE)
    }

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "edumame/screen")
            .setMethodCallHandler { call, result ->
                if (call.method != "keepOn") return@setMethodCallHandler result.notImplemented()
                if (call.arguments == true) window.addFlags(LayoutParams.FLAG_KEEP_SCREEN_ON)
                else window.clearFlags(LayoutParams.FLAG_KEEP_SCREEN_ON)
                result.success(null)
            }
    }
}
