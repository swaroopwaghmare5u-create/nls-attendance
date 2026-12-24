import { Batch, DailyFeedback, User } from '../types';

const DEFAULT_FORM_RESPONSE_URL =
  'https://docs.google.com/forms/d/e/1FAIpQLSfPRnGDFjXjY0GY7aR7ZP1W_S6zxg2jcK2QCvOnAdeA4Z9ffA/formResponse';

function deriveFormResponseUrl(formViewUrl?: string): string {
  const clean = (formViewUrl || '').trim();
  if (!clean.includes('docs.google.com/forms/')) return DEFAULT_FORM_RESPONSE_URL;
  return clean.replace(/\/viewform(\?.*)?$/i, '/formResponse').replace(/\/edit(\?.*)?$/i, '/formResponse');
}

function matchBatchOption(batchName?: string): string {
  const n = (batchName || '').toLowerCase();
  if (n.includes('ites') && n.includes('2')) return 'ITES Batch 2';
  if (n.includes('logistics') && n.includes('2')) return 'Logistics Batch 2';
  if (n.includes('logistics') && n.includes('1')) return 'Logistics Batch 1';
  if (n.includes('logistics')) return 'Logistics Batch 1';
  if (n.includes('ites') && n.includes('1')) return 'ITES Batch 1';
  return 'ITES Batch 1';
}

/**
 * Directly posts an in-app Daily Feedback entry to the official Google Form's
 * `/formResponse` endpoint so it is automatically recorded in the linked Google Sheet.
 * Uses mode: 'no-cors' (standard for Google Forms POST from Web/Capacitor WebView).
 */
export async function submitFeedbackToGoogleForm(
  entry: DailyFeedback,
  user: User,
  batch?: Batch,
  formViewUrl?: string
): Promise<{ ok: boolean; error?: string }> {
  if (!navigator.onLine) {
    return { ok: false, error: 'offline' };
  }

  try {
    const endpoint = deriveFormResponseUrl(formViewUrl);
    const [yyyy, mm, dd] = (entry.date || '').split('-');
    const body = new URLSearchParams();

    // Exact entry IDs verified from FB_PUBLIC_LOAD_DATA_ of the official form
    if (yyyy && mm && dd) {
      body.append('entry.2081288857_year', yyyy);
      body.append('entry.2081288857_month', String(Number(mm)));
      body.append('entry.2081288857_day', String(Number(dd)));
    }
    body.append('entry.974828899', user.name.trim());
    body.append('entry.406573360', matchBatchOption(batch?.name));
    body.append('entry.22083568', entry.rating || '5');
    body.append('entry.262455360', entry.likedSession || 'Yes, it was good');
    body.append('entry.1425419460', entry.learned.trim());

    const hasActivity = Boolean(entry.activities?.trim());
    body.append('entry.94824216', hasActivity ? 'Yes' : 'No');
    if (hasActivity) {
      body.append('entry.1341961416', entry.activities!.trim());
    }

    const hasDiff = Boolean(entry.difficulties?.trim());
    body.append(
      'entry.1993080259',
      hasDiff ? 'Difficulty understanding the topic' : 'No problems \u2014 everything was smooth'
    );
    if (hasDiff) {
      body.append('entry.740785001', entry.difficulties!.trim());
    }
    if (entry.suggestions?.trim()) {
      body.append('entry.394275626', entry.suggestions.trim());
    }

    await fetch(endpoint, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: body.toString(),
    });

    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'network' };
  }
}
