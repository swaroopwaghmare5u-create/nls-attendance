import { AppDatabase, Message } from '../types';
import { saveMediaBlob } from './db';

/**
 * NLS Google Drive (5 TB) Sync Engine
 * -----------------------------------
 * Stores 100% of app data, chat messages, photos, PDFs, voice notes, and
 * live attendance images INSIDE THE USER'S OWN GOOGLE DRIVE via a free
 * Google Apps Script Web App URL. Zero Firebase. Zero other cloud storage.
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
      message: 'Please paste your Google Apps Script Web App URL (starts with https://script.google.com/macros/s/...).',
    };
  }
  try {
    const res = await fetch(`${clean}?action=ping`, { cache: 'no-store' });
    const data = await res.json();
    if (data?.ok) {
      return {
        ok: true,
        message: 'Connected to live NLS Sync!',
        folderUrl: data.folderUrl,
      };
    }
    return { ok: false, message: data?.error || 'Drive endpoint responded with an error.' };
  } catch {
    return {
      ok: false,
      message: 'Could not reach sync server. Please check the URL and internet connection.',
    };
  }
}

/** Pull full database from Google Drive */
export async function pullFromGoogleDrive(url: string): Promise<Partial<AppDatabase> | null> {
  if (!url) return null;
  try {
    const res = await fetch(`${url}?action=pull`, { cache: 'no-store' });
    const data = await res.json();
    if (data?.ok && data?.db) return data.db as Partial<AppDatabase>;
    return null;
  } catch {
    return null;
  }
}

/** Fast chat-only delta poll for near-instant message sync */
export async function pullMessagesFromGoogleDrive(url: string, sinceIso = ''): Promise<Message[] | null> {
  if (!url) return null;
  try {
    const q = sinceIso ? `&since=${encodeURIComponent(sinceIso)}` : '';
    const res = await fetch(`${url}?action=messages${q}`, { cache: 'no-store' });
    const data = await res.json();
    if (data?.ok && Array.isArray(data.messages)) return data.messages as Message[];
    return null;
  } catch {
    return null;
  }
}

/** Upsert a single item to Google Drive DB JSON */
export async function upsertToGoogleDrive(
  url: string,
  collection: string,
  item: Record<string, any>
): Promise<boolean> {
  if (!url) return false;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // avoids CORS preflight on Apps Script!
      body: JSON.stringify({ action: 'upsert', collection, item }),
    });
    const data = await res.json();
    return Boolean(data?.ok);
  } catch {
    return false;
  }
}

export async function batchUpsertToGoogleDrive(
  url: string,
  collections: Record<string, any[]>
): Promise<boolean> {
  if (!url) return false;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'batch_upsert', collections }),
    });
    const data = await res.json();
    return Boolean(data?.ok);
  } catch {
    return false;
  }
}

export async function deleteFromGoogleDrive(url: string, collection: string, id: string): Promise<boolean> {
  if (!url) return false;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'delete', collection, id }),
    });
    const data = await res.json();
    return Boolean(data?.ok);
  } catch {
    return false;
  }
}

/**
 * Upload compressed photo, PDF, doc, or voice note DIRECTLY into your 5 TB Google Drive!
 * Falls back cleanly to local IndexedDB when offline or Drive URL not yet connected.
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

  if (driveUrl) {
    try {
      onProgress?.(35);
      const res = await fetch(driveUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'upload',
          folder,
          fileName,
          mimeType,
          base64: dataUrl,
        }),
      });
      onProgress?.(85);
      const data = await res.json();
      if (data?.ok && data?.url) {
        onProgress?.(100);
        return { url: data.url, inDrive: true };
      }
    } catch (err) {
      console.warn('Google Drive upload fell back to local storage:', err);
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
