package com.nls.studentapp;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.provider.Settings;
import android.speech.RecognizerIntent;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;

/**
 * Reliable Native Android Voice-to-Text Plugin for NLS Attendance.
 * - Explicitly requests RECORD_AUDIO runtime permission with Android popup.
 * - Launches official Android Voice Recognizer sheet (live mic meter, never hangs silently).
 * - Never swallows errors or leaves UI stuck on "Listening...".
 */
@CapacitorPlugin(
    name = "NativeVoice",
    permissions = {
        @Permission(strings = { Manifest.permission.RECORD_AUDIO }, alias = "microphone")
    }
)
public class NativeVoicePlugin extends Plugin {

    @PluginMethod
    public void listen(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "micPermissionCallback");
            return;
        }
        launchVoiceRecognizer(call);
    }

    @PermissionCallback
    private void micPermissionCallback(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) {
            launchVoiceRecognizer(call);
        } else {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("reason", "permission_denied");
            ret.put("message", "Microphone permission denied. Please allow Microphone in Settings → Apps → NLS Attendance.");
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            Uri uri = Uri.fromParts("package", getActivity().getPackageName(), null);
            intent.setData(uri);
            getActivity().startActivity(intent);
            call.resolve(new JSObject().put("ok", true));
        } catch (Exception ex) {
            call.resolve(new JSObject().put("ok", false));
        }
    }

    private void launchVoiceRecognizer(PluginCall call) {
        String lang = call.getString("language", "en-IN");
        String prompt = call.getString("prompt", "Speak now...");

        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, lang);
        intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        intent.putExtra(RecognizerIntent.EXTRA_PROMPT, prompt);
        intent.putExtra("android.speech.extras.SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MS", 2500L);
        intent.putExtra("android.speech.extras.SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MS", 2000L);
        intent.putExtra("android.speech.extras.SPEECH_INPUT_MINIMUM_LENGTH_MS", 4000L);

        try {
            startActivityForResult(call, intent, "handleVoiceResult");
        } catch (Exception ex) {
            // Try fallback generic prompt if language extras fail
            try {
                Intent fallback = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                fallback.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                fallback.putExtra(RecognizerIntent.EXTRA_PROMPT, prompt);
                startActivityForResult(call, fallback, "handleVoiceResult");
            } catch (Exception ex2) {
                JSObject ret = new JSObject();
                ret.put("ok", false);
                ret.put("reason", "no_service");
                ret.put("message", "Google Voice Typing is disabled or missing on this phone. Please enable Google app or tap the mic icon on your keyboard.");
                call.resolve(ret);
            }
        }
    }

    @ActivityCallback
    private void handleVoiceResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject ret = new JSObject();
        if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
            ArrayList<String> matches = result.getData().getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            String text = (matches != null && !matches.isEmpty() && matches.get(0) != null)
                ? matches.get(0).trim()
                : "";
            if (!text.isEmpty()) {
                ret.put("ok", true);
                ret.put("text", text);
            } else {
                ret.put("ok", false);
                ret.put("reason", "no_speech");
                ret.put("message", "Didn't catch anything — tap Talk and speak clearly.");
            }
        } else {
            // User cancelled dialog or closed without speaking
            ret.put("ok", false);
            ret.put("reason", "cancelled");
            ret.put("message", "");
        }
        call.resolve(ret);
    }
}
