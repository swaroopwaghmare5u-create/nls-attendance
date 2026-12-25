package com.nls.studentapp;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import java.util.Calendar;
import java.util.HashSet;
import java.util.Set;
import java.util.TimeZone;

public class NlsBackgroundSyncReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        SharedPreferences prefs = context.getSharedPreferences(NlsNotifierHelper.PREFS, Context.MODE_PRIVATE);
        String role = prefs.getString("role", "");
        String batchName = prefs.getString("batchName", "");

        if (Intent.ACTION_BOOT_COMPLETED.equals(action)) {
            if (role != null && !role.isEmpty()) {
                NlsNotifierHelper.scheduleBackgroundSync(context);
                NlsNotifierHelper.scheduleDailyReminders(context, role, batchName);
            }
            return;
        }

        if (NlsNotifierHelper.ACTION_REMINDER.equals(action)) {
            // Re-schedule next day's exact alarms immediately so Mon-Sat schedule stays exact
            if ("student".equals(role)) {
                NlsNotifierHelper.scheduleDailyReminders(context, role, batchName);
            }

            // Skip Sundays for systematic Mon-Sat training schedule
            Calendar ist = Calendar.getInstance(TimeZone.getTimeZone("Asia/Kolkata"));
            if (ist.get(Calendar.DAY_OF_WEEK) == Calendar.SUNDAY) return;

            String todayIso = NlsNotifierHelper.todayIstIso();
            Set<String> holidayDates = prefs.getStringSet("holidayDates", new HashSet<>());
            if (holidayDates != null && holidayDates.contains(todayIso)) return;

            String lastCheckIn = prefs.getString("lastCheckInDate", "");
            String lastCheckOut = prefs.getString("lastCheckOutDate", "");
            boolean checkedInToday = todayIso.equals(lastCheckIn);
            boolean checkedOutToday = todayIso.equals(lastCheckOut);

            String type = intent.getStringExtra(NlsNotifierHelper.EXTRA_REMINDER_TYPE);
            if ("alarm_checkin".equals(type) || "checkin".equals(type)) {
                if (checkedInToday) return;
                NlsNotifierHelper.showAlarmNotification(
                    context,
                    "⏰ Check-In Alarm!",
                    "Your class has started! Tap to open the live camera and mark your Check-In attendance right now.",
                    "checkin",
                    5101
                );
            } else if ("alarm_checkout".equals(type)) {
                if (!checkedInToday || checkedOutToday) return;
                NlsNotifierHelper.showAlarmNotification(
                    context,
                    "⏰ Lecture Ended — Check-Out!",
                    "Your class just ended. Tap to open the camera and mark your live Check-Out photo before leaving!",
                    "checkout",
                    5103
                );
            } else if ("alarm_checkout_final".equals(type)) {
                if (!checkedInToday || checkedOutToday) return;
                NlsNotifierHelper.showAlarmNotification(
                    context,
                    "🚨 5:30 PM Urgent Check-Out!",
                    "You still have not posted today's Check-Out photo! Tap immediately to mark your out-time.",
                    "checkout",
                    5104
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
