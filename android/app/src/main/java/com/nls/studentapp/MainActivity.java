package com.nls.studentapp;

import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import androidx.activity.EdgeToEdge;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeVoicePlugin.class);
        registerPlugin(NlsNotifyPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        NlsNotifyPlugin.captureIntent(getIntent());

        // Ensure WebView never renders underneath the Android status bar (clock/battery)
        // or the bottom gesture/navigation bar on Android 15+ Edge-to-Edge devices.
        View root = findViewById(android.R.id.content);
        if (root != null) {
            ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
                Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars());
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return insets;
            });
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        NlsNotifyPlugin.captureIntent(intent);
    }
}
