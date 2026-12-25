import { Batch, HolidayRecord } from '../types';

export interface BatchTimingRule {
  lateAfterMinutes: number; // IST minutes from midnight
  lateLabel: string;
  earlyBeforeMinutes: number; // IST minutes from midnight
  earlyLabel: string;
  shiftLabel: string;
}

const BATCH_1_RULE: BatchTimingRule = {
  lateAfterMinutes: 10 * 60 + 15, // 10:15 AM IST
  lateLabel: '10:15 AM',
  earlyBeforeMinutes: 12 * 60 + 50, // 12:50 PM IST
  earlyLabel: '12:50 PM',
  shiftLabel: '10:15 AM – 12:50 PM',
};

const BATCH_2_RULE: BatchTimingRule = {
  lateAfterMinutes: 14 * 60 + 30, // 2:30 PM IST
  lateLabel: '2:30 PM',
  earlyBeforeMinutes: 16 * 60 + 30, // 4:30 PM IST
  earlyLabel: '4:30 PM',
  shiftLabel: '2:30 PM – 4:30 PM',
};

export function isBatch2(batch?: Batch): boolean {
  if (!batch) return false;
  if (batch.id === 'b_ites_2' || batch.id === 'b_log_2') return true;
  const n = (batch.name || '').toLowerCase().replace(/\s+/g, ' ').trim();
  return n.includes('batch 2') || n.endsWith(' 2') || n.includes('-2');
}

export function isItesBatch1(batch?: Batch): boolean {
  if (!batch) return false;
  if (batch.id === 'b_ites_1') return true;
  const n = (batch.name || '').toLowerCase().replace(/\s+/g, ' ').trim();
  return n.includes('ites batch 1') || n === 'ites 1' || n.includes('ites-1');
}

export function getBatchTimingRule(batch?: Batch): BatchTimingRule {
  // Batch 2 (ITES Batch 2 & Logistics Batch 2): 2:30 PM – 4:30 PM IST
  if (isBatch2(batch)) return BATCH_2_RULE;
  // Batch 1 (ITES Batch 1 & Logistics Batch 1) & default: 10:15 AM – 12:50 PM IST
  return BATCH_1_RULE;
}

/** Exact IST minutes since midnight (0..1439) regardless of device timezone */
export function getIstMinutesOfDay(dateOrIso?: Date | string): number {
  const d = dateOrIso ? new Date(dateOrIso) : new Date();
  const safeDate = isNaN(d.getTime()) ? new Date() : d;
  // getTime() is ALWAYS UTC epoch ms — add +5:30 (330 min) directly and read UTC fields!
  const ist = new Date(safeDate.getTime() + 330 * 60000);
  return ist.getUTCHours() * 60 + ist.getUTCMinutes();
}

export function formatIstTime12(minsOfDay: number): string {
  const h24 = Math.floor(minsOfDay / 60) % 24;
  const m = minsOfDay % 60;
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
}

export interface TimingCheckResult {
  requiresReason: boolean;
  kind: 'late' | 'early_leave' | null;
  ruleLabel: string;
  actualLabel: string;
  diffMinutes: number;
}

export function checkAttendanceTiming(
  mode: 'checkin' | 'checkout' | 'assignment',
  batch?: Batch,
  capturedAtIso?: string
): TimingCheckResult {
  const actualMins = getIstMinutesOfDay(capturedAtIso);
  const actualLabel = formatIstTime12(actualMins);
  const rule = getBatchTimingRule(batch);
  if (mode === 'assignment') {
    return { requiresReason: false, kind: null, ruleLabel: '', actualLabel, diffMinutes: 0 };
  }

  if (mode === 'checkin' && actualMins > rule.lateAfterMinutes) {
    return {
      requiresReason: true,
      kind: 'late',
      ruleLabel: rule.lateLabel,
      actualLabel,
      diffMinutes: actualMins - rule.lateAfterMinutes,
    };
  }

  if (mode === 'checkout' && actualMins < rule.earlyBeforeMinutes) {
    return {
      requiresReason: true,
      kind: 'early_leave',
      ruleLabel: rule.earlyLabel,
      actualLabel,
      diffMinutes: rule.earlyBeforeMinutes - actualMins,
    };
  }

  return { requiresReason: false, kind: null, ruleLabel: rule.lateLabel, actualLabel, diffMinutes: 0 };
}

export const LATE_CHECKIN_REASONS = [
  'Local Train Delay',
  'Heavy Traffic',
  'Bus Late',
  'Not Feeling Well',
  'Family Work',
];

export const EARLY_CHECKOUT_REASONS = [
  'Not Feeling Well',
  'Family Emergency',
  'College / Exam',
  'Medical Appointment',
  'Trainer Permission',
];

/** Returns true when YYYY-MM-DD falls on a Sunday (always a holiday!) */
export function isSundayISO(iso: string): boolean {
  if (!iso || iso.length < 10) return false;
  const d = new Date(`${iso.slice(0, 10)}T12:00:00+05:30`);
  if (isNaN(d.getTime())) return false;
  return d.getUTCDay() === 0;
}

export function getHolidayInfo(
  holidays: HolidayRecord[] | undefined,
  iso: string,
  batchId?: string
): { isHoliday: boolean; title: string; isSunday: boolean; customRecord?: HolidayRecord } {
  const custom = (holidays || []).find(
    (h) =>
      h.date === iso &&
      (!batchId || h.batchIds.includes('all') || h.batchIds.includes(batchId))
  );
  if (custom) {
    return { isHoliday: true, title: custom.title || 'Holiday', isSunday: isSundayISO(iso), customRecord: custom };
  }
  if (isSundayISO(iso)) {
    return { isHoliday: true, title: 'Sunday Holiday', isSunday: true };
  }
  return { isHoliday: false, title: '', isSunday: false };
}

export function daysFromTodayLabel(targetIso: string, todayIso: string): string {
  const t1 = new Date(`${todayIso.slice(0, 10)}T00:00:00Z`).getTime();
  const t2 = new Date(`${targetIso.slice(0, 10)}T00:00:00Z`).getTime();
  const diffDays = Math.round((t2 - t1) / 86400000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Tomorrow';
  if (diffDays > 1) return `In ${diffDays} days`;
  return 'Past';
}
