import { AppDatabase, Message } from '../types';
import { saveMediaBlob } from './db';
import {
  createIdempotencyKey,
  enqueueSyncJob,
  fetchWithTimeout,
  getCached,
  invalidateCache,
  loadSyncQueue,
  logEvent,
  replaceSyncQueue,
  setCached,
  syncCircuit,
} from './runtime';

/**
 * NLS Live Sync Engine
 * --------------------
 * Hardened with TTL caching, AbortController API timeouts, circuit breaker,
 * idempotency keys, persistent offline job queue, structured logging, and p95 latency tracking.
 */

const GDRIVE_URL_KEY = 'nls_gdrive_webapp_url_v1';
export const DEFAULT_GDRIVE_WEBAPP_URL =
  'https://script.google.com/macros/s/AKfycbz1O_9K16SbQA78W_2_TevDKhI5X2zCN0ssljKggvKw_ld119UfyTS3d0XHTsngGLAsNw/exec';

export function getGoogleDriveUrl(): string {
  const envUrl = (import.meta as any).env?.VITE_GDRIVE_WEBAPP_URL || '';
  if (envUrl) return envUrl.trim();
  try {
    const saved = (localStorage.getItem(GDRIVE_URL_KEY) || '').trim();
    if (saved) return saved;
  } catch {
    // ignore
  }
  return DEFAULT_GDRIVE_WEBAPP_URL;
}

export function saveGoogleDriveUrl(url: string): void {
  try {
    const clean = url.trim();
    if (clean) localStorage.setItem(GDRIVE_URL_KEY, clean);
    else localStorage.removeItem(GDRIVE_URL_KEY);
    invalidateCache();
  } catch {
    // ignore
  }
}

export async function testGoogleDriveConnection(
  url: string
): Promise<{ ok: boolean; message: string; folderUrl?: string }> {
  const clean = url.trim();
  if (!clean.startsWith('https://script.google.com/')) {
    return {
      ok: false,
      message: 'Please paste your Apps Script Web App URL (starts with https://script.google.com/macros/s/...).',
    };
  }
  try {
    const res = await fetchWithTimeout(`${clean}?action=ping`, { cache: 'no-store' }, 12000);
    const data = await res.json();
    if (data?.ok) {
      syncCircuit.recordSuccess();
      logEvent('INFO', 'sync', 'Ping OK');
      return {
        ok: true,
        message: 'Connected to live NLS Sync!',
        folderUrl: data.folderUrl,
      };
    }
    return { ok: false, message: data?.error || 'Sync endpoint responded with an error.' };
  } catch {
    logEvent('WARN', 'sync', 'Ping failed or timed out');
    return {
      ok: false,
      message: 'Could not reach sync server. Please check the URL and internet connection.',
    };
  }
}

/** Pull full database with TTL cache + timeout + circuit breaker */
export async function pullFromGoogleDrive(
  url: string,
  options: { bypassCache?: boolean } = {}
): Promise<Partial<AppDatabase> | null> {
  if (!url) return null;
  const cacheKey = `pull:${url}`;
  if (!options.bypassCache) {
    const cached = getCached<Partial<AppDatabase>>(cacheKey);
    if (cached) return cached;
  }
  if (!syncCircuit.allowRequest()) {
    logEvent('WARN', 'sync', 'Pull skipped — circuit open', { waitSec: syncCircuit.remainingCooldownSec() });
    return null;
  }
  try {
    const res = await fetchWithTimeout(`${url}?action=pull`, { cache: 'no-store' }, 14000);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data?.ok && data?.db) {
      syncCircuit.recordSuccess();
      setCached(cacheKey, data.db as Partial<AppDatabase>, 15_000);
      return data.db as Partial<AppDatabase>;
    }
    syncCircuit.recordFailure();
    return null;
  } catch (err: any) {
    syncCircuit.recordFailure();
    logEvent('ERROR', 'sync', 'Pull failed', { reason: String(err?.name || err?.message || 'err') });
    return null;
  }
}

/** Fast chat-only delta poll with 2s TTL cache + circuit breaker */
export async function pullMessagesFromGoogleDrive(url: string, sinceIso = ''): Promise<Message[] | null> {
  if (!url) return null;
  const cacheKey = `msgs:${url}:${sinceIso}`;
  const cached = getCached<Message[]>(cacheKey);
  if (cached) return cached;
  if (!syncCircuit.allowRequest()) return null;

  try {
    const q = sinceIso ? `&since=${encodeURIComponent(sinceIso)}` : '';
    const res = await fetchWithTimeout(`${url}?action=messages${q}`, { cache: 'no-store' }, 10000);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data?.ok && Array.isArray(data.messages)) {
      syncCircuit.recordSuccess();
      setCached(cacheKey, data.messages as Message[], 2000);
      return data.messages as Message[];
    }
    syncCircuit.recordFailure();
    return null;
  } catch {
    syncCircuit.recordFailure();
    return null;
  }
}

async function postSyncPayload(
  url: string,
  payload: Record<string, any>,
  timeoutMs = 18000
): Promise<boolean> {
  if (!syncCircuit.allowRequest()) return false;
  try {
    const res = await fetchWithTimeout(
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // avoids CORS preflight on Apps Script
        body: JSON.stringify(payload),
      },
      timeoutMs
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data?.ok) {
      syncCircuit.recordSuccess();
      invalidateCache('pull:');
      if (payload.collection === 'messages' || payload.collections?.messages) {
        invalidateCache('msgs:');
      }
      return true;
    }
    syncCircuit.recordFailure();
    return false;
  } catch (err: any) {
    syncCircuit.recordFailure();
    logEvent('WARN', 'sync', 'POST failed — queued for retry', {
      action: String(payload.action || ''),
      reason: String(err?.name || 'err'),
    });
    return false;
  }
}

/** Upsert a single item with idempotency key + offline queue fallback */
export async function upsertToGoogleDrive(
  url: string,
  collection: string,
  item: Record<string, any>
): Promise<boolean> {
  if (!url) return false;
  const idempotencyKey = createIdempotencyKey(`up_${collection}`);
  const payload = { action: 'upsert', collection, item, idempotencyKey };
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    enqueueSyncJob({ action: 'upsert', idempotencyKey, payload });
    return false;
  }
  const ok = await postSyncPayload(url, payload);
  if (!ok) enqueueSyncJob({ action: 'upsert', idempotencyKey, payload });
  return ok;
}

export async function batchUpsertToGoogleDrive(
  url: string,
  collections: Record<string, any[]>
): Promise<boolean> {
  if (!url) return false;
  const idempotencyKey = createIdempotencyKey('batch');
  const payload = { action: 'batch_upsert', collections, idempotencyKey };
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    enqueueSyncJob({ action: 'batch_upsert', idempotencyKey, payload });
    return false;
  }
  const ok = await postSyncPayload(url, payload, 22000);
  if (!ok) enqueueSyncJob({ action: 'batch_upsert', idempotencyKey, payload });
  return ok;
}

export async function deleteFromGoogleDrive(url: string, collection: string, id: string): Promise<boolean> {
  if (!url) return false;
  const idempotencyKey = createIdempotencyKey(`del_${collection}`);
  const payload = { action: 'delete', collection, id, idempotencyKey };
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    enqueueSyncJob({ action: 'delete', idempotencyKey, payload });
    return false;
  }
  const ok = await postSyncPayload(url, payload);
  if (!ok) enqueueSyncJob({ action: 'delete', idempotencyKey, payload });
  return ok;
}

/** Drain queued offline writes in FIFO order when connectivity returns */
export async function flushOfflineSyncQueue(url: string): Promise<{ flushed: number; remaining: number }> {
  if (!url || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return { flushed: 0, remaining: loadSyncQueue().length };
  }
  const queue = loadSyncQueue();
  if (queue.length === 0) return { flushed: 0, remaining: 0 };

  const remaining = [];
  let flushed = 0;
  for (const job of queue) {
    if (!syncCircuit.allowRequest()) {
      remaining.push(job);
      continue;
    }
    const ok = await postSyncPayload(url, job.payload, 20000);
    if (ok) {
      flushed += 1;
    } else if (job.attempts < 5) {
      remaining.push({ ...job, attempts: job.attempts + 1 });
    }
  }
  replaceSyncQueue(remaining);
  if (flushed > 0) logEvent('INFO', 'queue', 'Flushed queued writes', { flushed, remaining: remaining.length });
  return { flushed, remaining: remaining.length };
}

/**
 * Upload compressed photo, PDF, doc, or voice note to NLS Sync storage.
 * Falls back cleanly to local IndexedDB when offline or on timeout.
 */
export async function uploadFileToGoogleDrive(
  driveUrl: string,
  fileOrDataUrl: File | Blob | string,
  folder: 'chat_photos' | 'chat_pdfs' | 'chat_voice' | 'attendance_photos' | 'submissions',
  fileName: string,
  onProgress?: (pct: number) => void
): Promise<{ url: string; inDrive: boolean }> {
  let dataUrl = '';
  let mimeType = 'application/octet-stream';

  if (typeof fileOrDataUrl === 'string') {
    dataUrl = fileOrDataUrl;
    const m = dataUrl.match(/^data:([^;]+);base64,/);
    if (m) mimeType = m[1];
  } else {
    mimeType = fileOrDataUrl.type || mimeType;
    dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(fileOrDataUrl);
    });
  }

  if (driveUrl && syncCircuit.allowRequest()) {
    try {
      onProgress?.(35);
      const res = await fetchWithTimeout(
        driveUrl,
        {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'upload',
            folder,
            fileName,
            mimeType,
            base64: dataUrl,
            idempotencyKey: createIdempotencyKey('upl'),
          }),
        },
        35000
      );
      onProgress?.(85);
      const data = await res.json();
      if (data?.ok && data?.url) {
        syncCircuit.recordSuccess();
        onProgress?.(100);
        return { url: data.url, inDrive: true };
      }
      syncCircuit.recordFailure();
    } catch {
      syncCircuit.recordFailure();
      logEvent('WARN', 'upload', 'Fell back to local IndexedDB', { folder });
    }
  }

  // Local offline fallback (IndexedDB)
  const localRef = await saveMediaBlob(`gd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, dataUrl);
  onProgress?.(100);
  return { url: localRef, inDrive: false };
}

export function extractFirstUrl(text: string): string | undefined {
  const m = text.match(/https?:\/\/[^\s<>"']+/i);
  return m ? m[0] : undefined;
}

export function formatBytes(bytes?: number): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
