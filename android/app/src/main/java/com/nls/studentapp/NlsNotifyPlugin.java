package com.nls.studentapp;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.HashSet;
import java.util.Set;

@CapacitorPlugin(
    name = "NlsNotify",
    permissions = {
        @Permission(strings = { Manifest.permission.POST_NOTIFICATIONS }, alias = "notifications")
    }
)
public class NlsNotifyPlugin extends Plugin {

    private static JSObject pendingAction = null;

    public static void captureIntent(Intent intent) {
        if (intent == null) return;
        String category = intent.getStringExtra(NlsNotifierHelper.EXTRA_CATEGORY);
        String threadId = intent.getStringExtra(NlsNotifierHelper.EXTRA_THREAD_ID);
        String target = intent.getStringExtra(NlsNotifierHelper.EXTRA_TARGET);
        if (category != null || threadId != null || target != null) {
            JSObject obj = new JSObject();
            obj.put("category", category == null ? "" : category);
            obj.put("threadId", threadId == null ? "" : threadId);
            obj.put("target", target == null ? "" : target);
            pendingAction = obj;
        }
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        NlsNotifierHelper.ensureChannels(getContext());
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            call.resolve(new JSObject().put("granted", true));
            return;
        }
        if (getPermissionState("notifications") == PermissionState.GRANTED) {
            call.resolve(new JSObject().put("granted", true));
            return;
        }
        requestPermissionForAlias("notifications", call, "notifPermCallback");
    }

    @PermissionCallback
    private void notifPermCallback(PluginCall call) {
        boolean ok = getPermissionState("notifications") == PermissionState.GRANTED;
        call.resolve(new JSObject().put("granted", ok));
    }

    @PluginMethod
    public void syncConfig(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences prefs = ctx.getSharedPreferences(NlsNotifierHelper.PREFS, Context.MODE_PRIVATE);
        SharedPreferences.Editor ed = prefs.edit();

        ed.putString("driveUrl", call.getString("driveUrl", ""));
        ed.putString("userId", call.getString("userId", ""));
        ed.putString("role", call.getString("role", ""));
        ed.putString("batchId", call.getString("batchId", ""));
        ed.putString("batchName", call.getString("batchName", ""));
        ed.putString("lastCheckInDate", call.getString("lastCheckInDate", ""));
        ed.putString("lastCheckOutDate", call.getString("lastCheckOutDate", ""));

        Set<String> holSet = new HashSet<>();
        JSArray holArr = call.getArray("holidayDates");
        if (holArr != null) {
            for (int i = 0; i < holArr.length(); i++) {
                try {
                    String s = holArr.getString(i);
                    if (s != null && !s.isEmpty()) holSet.add(s);
                } catch (Exception ignored) {}
            }
        }
        ed.putStringSet("holidayDates", holSet);

        // Merge currently known IDs so we only notify on genuinely new events
        putIdSet(ed, "seenMsgIds", prefs.getStringSet("seenMsgIds", new HashSet<>()), call.getArray("msgIds"));
        putIdSet(ed, "seenAssignIds", prefs.getStringSet("seenAssignIds", new HashSet<>()), call.getArray("assignIds"));
        putIdSet(ed, "seenNoticeIds", prefs.getStringSet("seenNoticeIds", new HashSet<>()), call.getArray("noticeIds"));
        ed.putBoolean("seeded", true);
        ed.apply();

        NlsNotifierHelper.ensureChannels(ctx);
        NlsNotifierHelper.scheduleBackgroundSync(ctx);
        NlsNotifierHelper.scheduleDailyReminders(ctx, call.getString("role", ""), call.getString("batchName", ""));

        call.resolve(new JSObject().put("ok", true));
    }

    private void putIdSet(SharedPreferences.Editor ed, String key, Set<String> existing, JSArray arr) {
        Set<String> merged = new HashSet<>(existing);
        if (arr != null) {
            for (int i = 0; i < arr.length(); i++) {
                try {
                    String s = arr.getString(i);
                    if (s != null && !s.isEmpty()) merged.add(s);
                } catch (Exception ignored) {}
            }
        }
        ed.putStringSet(key, merged);
    }

    @PluginMethod
    public void show(PluginCall call) {
        String category = call.getString("category", "notice");
        String title = call.getString("title", "NLS Attendance");
        String body = call.getString("body", "");
        String threadId = call.getString("threadId", "");
        String target = call.getString("target", "");
        int id = call.getInt("id", (int) (System.currentTimeMillis() & 0x7fffffff));

        NlsNotifierHelper.showNotification(getContext(), category, title, body, threadId, target, id);
        call.resolve(new JSObject().put("ok", true));
    }

    @PluginMethod
    public void getPendingAction(PluginCall call) {
        JSObject out = pendingAction;
        pendingAction = null;
        if (out == null) {
            call.resolve(new JSObject().put("hasAction", false));
        } else {
            out.put("hasAction", true);
            call.resolve(out);
        }
    }

    @PluginMethod
    public void clearConfig(PluginCall call) {
        getContext().getSharedPreferences(NlsNotifierHelper.PREFS, Context.MODE_PRIVATE).edit().clear().apply();
        call.resolve(new JSObject().put("ok", true));
    }
}
