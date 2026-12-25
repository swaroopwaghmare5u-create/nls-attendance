package com.nls.studentapp;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import androidx.core.app.NotificationCompat;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Shared helper for Instagram-style categorized Android notifications & background Drive polling.
 * Uses only Android SDK + AndroidX Core (zero Firebase / zero external paid servers).
 */
public class NlsNotifierHelper {

    public static final String PREFS = "nls_notify_prefs";
    public static final String CH_CHAT = "nls_chat";
    public static final String CH_ASSIGNMENT = "nls_assignments";
    public static final String CH_NOTICE = "nls_notices";
    public static final String CH_ATTENDANCE = "nls_attendance";
    public static final String CH_REMINDER = "nls_reminders";
    public static final String CH_ALARM = "nls_alarm";

    public static final String ACTION_BG_SYNC = "com.nls.studentapp.ACTION_BG_SYNC";
    public static final String ACTION_REMINDER = "com.nls.studentapp.ACTION_REMINDER";

    public static final String EXTRA_CATEGORY = "nls_category";
    public static final String EXTRA_THREAD_ID = "nls_thread_id";
    public static final String EXTRA_TARGET = "nls_target";
    public static final String EXTRA_REMINDER_TYPE = "nls_reminder_type";

    public static void ensureChannels(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        createChannel(nm, CH_CHAT, "Messages & Chat", "Direct messages and batch chats", NotificationManager.IMPORTANCE_HIGH);
        createChannel(nm, CH_ASSIGNMENT, "Assignments & Tasks", "New homework and due reminders", NotificationManager.IMPORTANCE_HIGH);
        createChannel(nm, CH_NOTICE, "Events & Notices", "Announcements and institute events", NotificationManager.IMPORTANCE_DEFAULT);
        createChannel(nm, CH_ATTENDANCE, "Attendance Alerts", "Late check-ins and early leave alerts", NotificationManager.IMPORTANCE_HIGH);
        createChannel(nm, CH_REMINDER, "Daily Reminders", "Check-in and daily feedback reminders", NotificationManager.IMPORTANCE_DEFAULT);
        createAlarmChannel(nm);
    }

    private static Uri getAlarmSoundUri() {
        Uri uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        if (uri == null) uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        if (uri == null) uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        return uri;
    }

    private static void createAlarmChannel(NotificationManager nm) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationChannel ch = new NotificationChannel(CH_ALARM, "Check-In / Check-Out Alarms", NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("Urgent alarm sound reminders when check-in or check-out is missed");
        ch.enableVibration(true);
        ch.setVibrationPattern(new long[] { 0, 600, 250, 600, 250, 600 });
        ch.setShowBadge(true);
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        AudioAttributes attrs = new AudioAttributes.Builder()
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .setUsage(AudioAttributes.USAGE_ALARM)
            .build();
        ch.setSound(getAlarmSoundUri(), attrs);
        ch.enableLights(true);
        nm.createNotificationChannel(ch);
    }

    public static String todayIstIso() {
        SimpleDateFormat sdf = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        sdf.setTimeZone(TimeZone.getTimeZone("Asia/Kolkata"));
        return sdf.format(Calendar.getInstance(TimeZone.getTimeZone("Asia/Kolkata")).getTime());
    }

    public static void showAlarmNotification(
        Context ctx,
        String title,
        String body,
        String target,
        int notifId
    ) {
        ensureChannels(ctx);
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        Intent intent = new Intent(ctx, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        intent.putExtra(EXTRA_CATEGORY, "attendance");
        intent.putExtra(EXTRA_TARGET, target == null ? "checkin" : target);

        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pending = PendingIntent.getActivity(ctx, notifId, intent, piFlags);
        Uri alarmUri = getAlarmSoundUri();
        String actionLabel = "checkout".equals(target) ? "Check-Out Now" : "Check-In Now";

        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CH_ALARM)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setSubText("Attendance Alarm")
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setSound(alarmUri)
            .setVibrate(new long[] { 0, 600, 250, 600, 250, 600 })
            .setAutoCancel(true)
            .setOngoing(false)
            .setContentIntent(pending)
            .setFullScreenIntent(pending, true)
            .addAction(R.mipmap.ic_launcher, actionLabel, pending);

        try {
            nm.notify(notifId, b.build());
        } catch (SecurityException ignored) {
            // POST_NOTIFICATIONS not granted yet on Android 13+
        }
    }

    private static void createChannel(NotificationManager nm, String id, String name, String desc, int importance) {
        NotificationChannel ch = new NotificationChannel(id, name, importance);
        ch.setDescription(desc);
        ch.enableVibration(true);
        ch.setShowBadge(true);
        nm.createNotificationChannel(ch);
    }

    public static String channelForCategory(String category) {
        if (category == null) return CH_NOTICE;
        switch (category) {
            case "chat":
                return CH_CHAT;
            case "assignment":
                return CH_ASSIGNMENT;
            case "attendance":
                return CH_ATTENDANCE;
            case "reminder":
                return CH_REMINDER;
            default:
                return CH_NOTICE;
        }
    }

    public static void showNotification(
        Context ctx,
        String category,
        String title,
        String body,
        String threadId,
        String target,
        int notifId
    ) {
        ensureChannels(ctx);
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        String channelId = channelForCategory(category);
        Intent intent = new Intent(ctx, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        intent.putExtra(EXTRA_CATEGORY, category == null ? "notice" : category);
        if (threadId != null && !threadId.isEmpty()) {
            intent.putExtra(EXTRA_THREAD_ID, threadId);
        }
        if (target != null && !target.isEmpty()) {
            intent.putExtra(EXTRA_TARGET, target);
        }

        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pending = PendingIntent.getActivity(ctx, notifId, intent, piFlags);

        String subLabel;
        switch (category == null ? "notice" : category) {
            case "chat":
                subLabel = "Chat Message";
                break;
            case "assignment":
                subLabel = "New Assignment";
                break;
            case "attendance":
                subLabel = "Attendance Alert";
                break;
            case "reminder":
                subLabel = "Reminder";
                break;
            default:
                subLabel = "Event / Notice";
                break;
        }

        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, channelId)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setSubText(subLabel)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(
                "chat".equals(category) || "assignment".equals(category) || "attendance".equals(category)
                    ? NotificationCompat.PRIORITY_HIGH
                    : NotificationCompat.PRIORITY_DEFAULT
            )
            .setAutoCancel(true)
            .setContentIntent(pending)
            .setGroup("nls_" + channelId);

        try {
            nm.notify(notifId, b.build());
        } catch (SecurityException ignored) {
            // POST_NOTIFICATIONS not granted yet on Android 13+
        }
    }

    public static void scheduleBackgroundSync(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Intent i = new Intent(ctx, NlsBackgroundSyncReceiver.class);
        i.setAction(ACTION_BG_SYNC);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pi = PendingIntent.getBroadcast(ctx, 4100, i, flags);
        long intervalMs = 15L * 60L * 1000L; // every 15 minutes even when app is closed
        long firstAt = SystemClock.elapsedRealtime() + 5L * 60L * 1000L;
        am.setInexactRepeating(AlarmManager.ELAPSED_REALTIME_WAKEUP, firstAt, intervalMs, pi);
    }

    public static void scheduleDailyReminders(Context ctx, String role, String batchName) {
        if (!"student".equals(role)) return;
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;

        boolean isBatch2 = batchName != null && (batchName.toLowerCase().contains("batch 2") || batchName.trim().endsWith("2"));
        // Check-In Alarm (exact batch start time: Batch 1 = 10:15 AM, Batch 2 = 2:30 PM)
        int checkInHour = isBatch2 ? 14 : 10;
        int checkInMin = isBatch2 ? 30 : 15;
        // Post-Lecture Check-Out Alarm (right after lecture ends: Batch 1 = 12:55 PM, Batch 2 = 4:35 PM)
        int checkOutHour = isBatch2 ? 16 : 12;
        int checkOutMin = isBatch2 ? 35 : 55;
        // Gentle Daily Feedback Reminder (before leaving)
        int feedbackHour = isBatch2 ? 16 : 12;
        int feedbackMin = isBatch2 ? 20 : 40;

        scheduleOneExactDaily(am, ctx, 4201, "alarm_checkin", checkInHour, checkInMin);
        scheduleOneExactDaily(am, ctx, 4202, "feedback", feedbackHour, feedbackMin);
        scheduleOneExactDaily(am, ctx, 4203, "alarm_checkout", checkOutHour, checkOutMin);
        // Final 5:30 PM Check-Out Alarm for ALL batches if still not checked out
        scheduleOneExactDaily(am, ctx, 4204, "alarm_checkout_final", 17, 30);
    }

    private static void scheduleOneExactDaily(AlarmManager am, Context ctx, int reqCode, String type, int hour, int min) {
        Intent i = new Intent(ctx, NlsBackgroundSyncReceiver.class);
        i.setAction(ACTION_REMINDER);
        i.putExtra(EXTRA_REMINDER_TYPE, type);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pi = PendingIntent.getBroadcast(ctx, reqCode, i, flags);

        Calendar cal = Calendar.getInstance(TimeZone.getTimeZone("Asia/Kolkata"));
        cal.set(Calendar.HOUR_OF_DAY, hour);
        cal.set(Calendar.MINUTE, min);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        if (cal.getTimeInMillis() <= System.currentTimeMillis() + 5000L) {
            cal.add(Calendar.DAY_OF_YEAR, 1);
        }

        long triggerAt = cal.getTimeInMillis();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                if (am.canScheduleExactAlarms()) {
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                } else {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                }
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
            } else {
                am.setExact(AlarmManager.RTC_WAKEUP, triggerAt, pi);
            }
        } catch (SecurityException ignored) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, triggerAt, pi);
            }
        }
    }

    public static void runBackgroundPoll(Context ctx) {
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String driveUrl = prefs.getString("driveUrl", "");
        String userId = prefs.getString("userId", "");
        String role = prefs.getString("role", "");
        String batchId = prefs.getString("batchId", "");
        if (driveUrl == null || driveUrl.isEmpty() || userId == null || userId.isEmpty()) return;

        HttpURLConnection conn = null;
        try {
            URL url = new URL(driveUrl + "?action=pull");
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(12000);
            conn.setInstanceFollowRedirects(true);
            if (conn.getResponseCode() != 200) return;

            BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream()));
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = br.readLine()) != null) sb.append(line);
            br.close();

            JSONObject root = new JSONObject(sb.toString());
            if (!root.optBoolean("ok", false)) return;
            JSONObject db = root.optJSONObject("db");
            if (db == null) return;

            // Build user lookup map
            JSONArray usersArr = db.optJSONArray("users");
            java.util.HashMap<String, String> userNames = new java.util.HashMap<>();
            if (usersArr != null) {
                for (int i = 0; i < usersArr.length(); i++) {
                    JSONObject u = usersArr.optJSONObject(i);
                    if (u != null) userNames.put(u.optString("id"), u.optString("name", "NLS"));
                }
            }

            Set<String> seenMsgIds = new HashSet<>(prefs.getStringSet("seenMsgIds", new HashSet<>()));
            Set<String> seenAssignIds = new HashSet<>(prefs.getStringSet("seenAssignIds", new HashSet<>()));
            Set<String> seenNoticeIds = new HashSet<>(prefs.getStringSet("seenNoticeIds", new HashSet<>()));
            boolean seeded = prefs.getBoolean("seeded", false);

            // 1. Messages & Attendance Alerts
            JSONArray msgs = db.optJSONArray("messages");
            if (msgs != null) {
                for (int i = 0; i < msgs.length(); i++) {
                    JSONObject m = msgs.optJSONObject(i);
                    if (m == null) continue;
                    String id = m.optString("id");
                    if (id.isEmpty() || seenMsgIds.contains(id)) continue;
                    seenMsgIds.add(id);
                    if (!seeded) continue;

                    String senderId = m.optString("senderId");
                    if (userId.equals(senderId)) continue;
                    String receiverId = m.optString("receiverId");
                    String threadId = m.optString("threadId");
                    String msgText = m.optString("text", m.optString("fileName", "Sent a message"));

                    boolean forMe = false;
                    if ("admin".equals(role)) {
                        forMe = userId.equals(receiverId);
                    } else {
                        forMe = userId.equals(receiverId)
                            || ("batch:" + batchId).equals(threadId)
                            || "batch:all".equals(threadId);
                    }
                    if (!forMe) continue;

                    String senderName = userNames.getOrDefault(senderId, "NLS");
                    boolean isAttAlert = msgText.startsWith("Late Check-In Alert")
                        || msgText.startsWith("Early Check-Out Alert")
                        || msgText.startsWith("Late / Leave Note");
                    String category = isAttAlert ? "attendance" : "chat";
                    String title = isAttAlert
                        ? "⏰ " + (msgText.startsWith("Early") ? "Early Check-Out" : "Late / Leave Alert")
                        : (threadId.startsWith("batch:") ? "📢 " + senderName : "💬 " + senderName);

                    showNotification(ctx, category, title, msgText, threadId, isAttAlert ? "live" : "chat", id.hashCode());
                }
            }

            // 2. New Assignments (for students)
            JSONArray assigns = db.optJSONArray("assignments");
            if (assigns != null && !"admin".equals(role)) {
                for (int i = 0; i < assigns.length(); i++) {
                    JSONObject a = assigns.optJSONObject(i);
                    if (a == null) continue;
                    String id = a.optString("id");
                    if (id.isEmpty() || seenAssignIds.contains(id)) continue;
                    seenAssignIds.add(id);
                    if (!seeded) continue;

                    JSONArray bIds = a.optJSONArray("batchIds");
                    boolean forBatch = false;
                    if (bIds != null) {
                        for (int j = 0; j < bIds.length(); j++) {
                            String bid = bIds.optString(j);
                            if (batchId.equals(bid) || "all".equals(bid)) {
                                forBatch = true;
                                break;
                            }
                        }
                    }
                    if (!forBatch) continue;
                    showNotification(
                        ctx,
                        "assignment",
                        "📝 New Assignment: " + a.optString("title", "Task"),
                        a.optString("description", "Tap to view and submit your work."),
                        null,
                        "home",
                        id.hashCode()
                    );
                }
            }

            // 3. New Notices / Events (for students)
            JSONArray notices = db.optJSONArray("notices");
            if (notices != null && !"admin".equals(role)) {
                for (int i = 0; i < notices.length(); i++) {
                    JSONObject n = notices.optJSONObject(i);
                    if (n == null) continue;
                    String id = n.optString("id");
                    if (id.isEmpty() || seenNoticeIds.contains(id)) continue;
                    seenNoticeIds.add(id);
                    if (!seeded) continue;

                    showNotification(
                        ctx,
                        "notice",
                        "📢 " + n.optString("title", "New Event / Notice"),
                        n.optString("body", "Tap to read the latest update from your trainer."),
                        null,
                        "alerts",
                        id.hashCode()
                    );
                }
            }

            prefs.edit()
                .putBoolean("seeded", true)
                .putStringSet("seenMsgIds", seenMsgIds)
                .putStringSet("seenAssignIds", seenAssignIds)
                .putStringSet("seenNoticeIds", seenNoticeIds)
                .apply();
        } catch (Exception ignored) {
            // Silent retry on next scheduled background poll
        } finally {
            if (conn != null) conn.disconnect();
        }
    }
}
