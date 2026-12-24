package com.nls.studentapp;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import java.util.Calendar;
import java.util.TimeZone;

public class NlsBackgroundSyncReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();

        if (Intent.ACTION_BOOT_COMPLETED.equals(action)) {
            SharedPreferences prefs = context.getSharedPreferences(NlsNotifierHelper.PREFS, Context.MODE_PRIVATE);
            String role = prefs.getString("role", "");
            String batchName = prefs.getString("batchName", "");
            if (role != null && !role.isEmpty()) {
                NlsNotifierHelper.scheduleBackgroundSync(context);
                NlsNotifierHelper.scheduleDailyReminders(context, role, batchName);
            }
            return;
        }

        if (NlsNotifierHelper.ACTION_REMINDER.equals(action)) {
            // Skip Sundays for systematic Mon-Sat training schedule
            Calendar ist = Calendar.getInstance(TimeZone.getTimeZone("Asia/Kolkata"));
            if (ist.get(Calendar.DAY_OF_WEEK) == Calendar.SUNDAY) return;

            String type = intent.getStringExtra(NlsNotifierHelper.EXTRA_REMINDER_TYPE);
            if ("checkin".equals(type)) {
                NlsNotifierHelper.showNotification(
                    context,
                    "reminder",
                    "🔔 Attendance Reminder",
                    "Time for your class! Open NLS Attendance and mark your live Check-In photo.",
                    null,
                    "home",
                    5101
                );
            } else if ("feedback".equals(type)) {
                NlsNotifierHelper.showNotification(
                    context,
                    "reminder",
                    "🔔 Daily Feedback Reminder",
                    "Before leaving home, fill your End-of-Day Daily Feedback form inside NLS Attendance.",
                    null,
                    "feedback",
                    5102
                );
            }
            return;
        }

        if (NlsNotifierHelper.ACTION_BG_SYNC.equals(action)) {
            final PendingResult result = goAsync();
            new Thread(() -> {
                try {
                    NlsNotifierHelper.runBackgroundPoll(context.getApplicationContext());
                } finally {
                    result.finish();
                }
            }).start();
        }
    }
}
