import { Capacitor, registerPlugin } from '@capacitor/core';

export type NotificationCategory = 'chat' | 'assignment' | 'notice' | 'attendance' | 'reminder';

export interface NotificationPendingAction {
  hasAction: boolean;
  category?: NotificationCategory;
  threadId?: string;
  target?: 'chat' | 'home' | 'live' | 'alerts' | 'feedback' | 'checkin' | 'checkout' | '';
}

interface NlsNotifyPluginInterface {
  requestPermission(): Promise<{ granted: boolean }>;
  syncConfig(opts: {
    driveUrl: string;
    userId: string;
    role: string;
    batchId: string;
    batchName: string;
    lastCheckInDate?: string;
    lastCheckOutDate?: string;
    holidayDates?: string[];
    msgIds: string[];
    assignIds: string[];
    noticeIds: string[];
  }): Promise<{ ok: boolean }>;
  show(opts: {
    category: NotificationCategory;
    title: string;
    body: string;
    threadId?: string;
    target?: string;
    id?: number;
  }): Promise<{ ok: boolean }>;
  getPendingAction(): Promise<NotificationPendingAction>;
  clearConfig(): Promise<{ ok: boolean }>;
}

const NlsNotify = registerPlugin<NlsNotifyPluginInterface>('NlsNotify');

/** Canonical sorted DM thread ID so trainer/student/alerts ALWAYS match */
export function dmThreadId(userA: string, userB: string): string {
  return `dm:${[userA, userB].sort().join('_')}`;
}

/** Check whether a message belongs to a DM thread (supports legacy dm:a:b too!) */
export function matchesThreadId(msgThreadId: string, targetThreadId: string): boolean {
  if (!msgThreadId || !targetThreadId) return false;
  if (msgThreadId === targetThreadId) return true;
  if (targetThreadId.startsWith('dm:') && msgThreadId.startsWith('dm:')) {
    const normalize = (tid: string) =>
      tid
        .slice(3)
        .split(/[_:]/)
        .filter(Boolean)
        .sort()
        .join('_');
    return normalize(msgThreadId) === normalize(targetThreadId);
  }
  return false;
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await NlsNotify.requestPermission();
      return Boolean(res?.granted);
    } catch {
      return false;
    }
  }
  if (typeof Notification !== 'undefined') {
    if (Notification.permission === 'granted') return true;
    if (Notification.permission !== 'denied') {
      try {
        const res = await Notification.requestPermission();
        return res === 'granted';
      } catch {
        return false;
      }
    }
  }
  return false;
}

export async function syncNativeNotificationConfig(opts: {
  driveUrl: string;
  userId: string;
  role: string;
  batchId: string;
  batchName: string;
  lastCheckInDate?: string;
  lastCheckOutDate?: string;
  holidayDates?: string[];
  msgIds: string[];
  assignIds: string[];
  noticeIds: string[];
}): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await NlsNotify.syncConfig(opts);
  } catch {
    // ignore on older shell
  }
}

export async function showCategorizedNotification(opts: {
  category: NotificationCategory;
  title: string;
  body: string;
  threadId?: string;
  target?: 'chat' | 'home' | 'live' | 'alerts' | 'feedback';
  id?: number;
}): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      await NlsNotify.show(opts);
    } catch {
      // ignore
    }
    return;
  }
  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    try {
      const n = new Notification(opts.title, {
        body: opts.body,
        icon: './icon-192.png',
        tag: opts.id ? `nls_${opts.id}` : `nls_${opts.category}`,
      });
      setTimeout(() => n.close(), 6000);
    } catch {
      // ignore
    }
  }
}

export async function consumePendingNotificationAction(): Promise<NotificationPendingAction> {
  if (!Capacitor.isNativePlatform()) return { hasAction: false };
  try {
    return await NlsNotify.getPendingAction();
  } catch {
    return { hasAction: false };
  }
}

export async function clearNotificationConfig(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await NlsNotify.clearConfig();
  } catch {
    // ignore
  }
}
