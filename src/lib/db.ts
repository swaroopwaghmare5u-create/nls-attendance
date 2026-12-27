import { AppDatabase, DailyFeedback, NotebookNote, User } from '../types';
import { createSeedDatabase } from './seed';
import { todayISO, uid } from './utils';
import { logEvent } from './runtime';

const DB_KEY = 'nls_app_prod_v1';
const LEGACY_NOTES_KEY = 'nls_voice_notebook_v1';
const SESSION_KEY = 'nls_app_prod_session_v1';
const SESSION_USER_KEY = 'nls_app_prod_session_user_v1';

const IDB_NAME = 'nls_media_idb';
const IDB_STORE = 'blobs';

function openIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveMediaBlob(key: string, dataUrl: string): Promise<string> {
  const db = await openIdb();
  if (!db) return dataUrl;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(dataUrl, key);
      tx.oncomplete = () => resolve(`idb:${key}`);
      tx.onerror = () => resolve(dataUrl);
    } catch {
      resolve(dataUrl);
    }
  });
}

export async function getMediaBlob(ref: string | undefined): Promise<string | undefined> {
  if (!ref) return undefined;
  if (!ref.startsWith('idb:')) return ref;
  const key = ref.slice(4);
  const db = await openIdb();
  if (!db) return undefined;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : undefined);
      req.onerror = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  });
}

function loadLegacyNotes(): NotebookNote[] {
  try {
    const raw = localStorage.getItem(LEGACY_NOTES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((n) => n && n.id && n.studentId) : [];
  } catch {
    return [];
  }
}

export function loadDatabase(): AppDatabase {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppDatabase;
      if (parsed && Array.isArray(parsed.batches) && Array.isArray(parsed.users)) {
        const seed = createSeedDatabase();
        const existingNotes = Array.isArray(parsed.notebookNotes) ? parsed.notebookNotes : [];
        const legacyNotes = loadLegacyNotes();
        const noteMap = new Map<string, NotebookNote>();
        for (const n of legacyNotes) noteMap.set(n.id, n);
        for (const n of existingNotes) noteMap.set(n.id, n);
        const mergedNotes = Array.from(noteMap.values()).sort((a, b) =>
          (b.updatedAt || '').localeCompare(a.updatedAt || '')
        );
        return {
          ...seed,
          ...parsed,
          syllabus: parsed.syllabus?.length ? parsed.syllabus : seed.syllabus,
          syllabusProgress: Array.isArray(parsed.syllabusProgress) ? parsed.syllabusProgress : seed.syllabusProgress,
          timetable: parsed.timetable?.length ? parsed.timetable : seed.timetable,
          paperPattern: parsed.paperPattern?.length ? parsed.paperPattern : seed.paperPattern,
          duolingoLogs: Array.isArray(parsed.duolingoLogs) ? parsed.duolingoLogs : seed.duolingoLogs,
          notebookNotes: mergedNotes,
          holidays: Array.isArray(parsed.holidays) ? parsed.holidays : [],
          scheduledEvents: Array.isArray(parsed.scheduledEvents) ? parsed.scheduledEvents : [],
          settings: {
            ...seed.settings,
            ...(parsed.settings || {}),
            googleFormUrl: parsed.settings?.googleFormUrl || seed.settings.googleFormUrl,
            googleSheetJsonUrl: parsed.settings?.googleSheetJsonUrl || seed.settings.googleSheetJsonUrl,
          },
        };
      }
    }
  } catch {
    // fallback to seed
  }
  const seed = createSeedDatabase();
  const legacy = loadLegacyNotes();
  if (legacy.length) seed.notebookNotes = legacy;
  saveDatabase(seed);
  return seed;
}

export function saveDatabase(db: AppDatabase): void {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    logEvent('WARN', 'storage', 'LocalStorage quota reached');
  }
}

export function resetDemoDatabase(): AppDatabase {
  const seed = createSeedDatabase();
  saveDatabase(seed);
  return seed;
}

export function loadSessionUserId(): string | null {
  try {
    return localStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

export function saveSessionUserId(userId: string | null): void {
  try {
    if (userId) localStorage.setItem(SESSION_KEY, userId);
    else {
      localStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(SESSION_USER_KEY);
    }
  } catch {
    // ignore
  }
}

export function loadSessionUser(): User | null {
  try {
    const raw = localStorage.getItem(SESSION_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as User;
    return parsed && parsed.id && parsed.role ? parsed : null;
  } catch {
    return null;
  }
}

export function saveSessionUser(user: User | null): void {
  try {
    if (user) {
      localStorage.setItem(SESSION_KEY, user.id);
      localStorage.setItem(SESSION_USER_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(SESSION_USER_KEY);
    }
  } catch {
    // ignore
  }
}

/**
 * Auto-fetch JSON rows from linked Google Sheet / Apps Script Web App URL
 * and match entries to student accounts by Name / Roll No / Phone + Date.
 */
export async function syncGoogleSheetFeedback(
  db: AppDatabase
): Promise<{ nextDb: AppDatabase; syncedCount: number; status: string }> {
  const url = db.settings.googleSheetJsonUrl.trim();
  const nowIso = new Date().toISOString();

  // First flush any queued local entries as synced if online
  if (!url) {
    return {
      nextDb: {
        ...db,
        settings: {
          ...db.settings,
          lastSyncAt: nowIso,
          lastSyncStatus: 'Local Demo Mode active. Paste Google Sheet / Apps Script JSON URL in Admin Settings for live sync.',
        },
      },
      syncedCount: 0,
      status: 'no_url',
    };
  }

  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = await res.json();
    const rows: any[] = Array.isArray(payload)
      ? payload
      : payload.responses || payload.rows || payload.data || [];

    const existing = [...db.dailyFeedback];
    let added = 0;

    const pickField = (row: Record<string, any>, prefixes: string[]): string => {
      for (const p of prefixes) {
        if (row[p] !== undefined && row[p] !== null && String(row[p]).trim() !== '') return String(row[p]).trim();
      }
      for (const [k, v] of Object.entries(row)) {
        const kl = k.toLowerCase();
        if (prefixes.some((p) => kl.includes(p.toLowerCase())) && v !== undefined && v !== null && String(v).trim() !== '') {
          return String(v).trim();
        }
      }
      return '';
    };

    const toIstDate = (raw: string): string => {
      if (!raw) return todayISO();
      if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
      const d = new Date(raw);
      if (isNaN(d.getTime())) return todayISO();
      const ist = new Date(d.getTime() + 330 * 60000);
      return ist.toISOString().slice(0, 10);
    };

    for (const row of rows) {
      const nameOrRoll = pickField(row, ['rollNo', 'roll', 'Full Name', 'Student Name', 'name', 'पूर्ण नाव'])
        .trim()
        .toLowerCase();
      if (!nameOrRoll) continue;

      const student = db.users.find(
        (u) =>
          u.role === 'student' &&
          (u.rollNo.toLowerCase() === nameOrRoll ||
            u.name.toLowerCase() === nameOrRoll ||
            u.phone === nameOrRoll ||
            u.name.toLowerCase().includes(nameOrRoll) ||
            nameOrRoll.includes(u.name.toLowerCase()))
      );
      if (!student) continue;

      const rawDate = pickField(row, ['Date | तारीख', 'date', 'Timestamp', 'timestamp']);
      const date = toIstDate(rawDate);
      const learned = pickField(row, ['What did you learn today', 'What I learned', 'learned', 'learning']);
      const activities = pickField(row, ['what activity did you do', 'Activities done', 'activities']);
      const difficulties = [
        pickField(row, ['Describe your problem', 'Difficulties faced', 'difficulties']),
        pickField(row, ['Did you face any problem']),
      ]
        .filter(Boolean)
        .join(' — ');
      const suggestions = pickField(row, ['suggestions', 'changes', 'सूचना']);

      if (!learned && !activities && !difficulties) continue;

      const matchIdx = existing.findIndex((f) => f.studentId === student.id && f.date === date);
      const entry: DailyFeedback = {
        id: matchIdx >= 0 ? existing[matchIdx].id : uid('fb'),
        studentId: student.id,
        date,
        learned: learned || activities || 'Submitted via Google Form',
        activities,
        difficulties,
        suggestions,
        syncedFromGoogleForm: true,
        pendingSync: false,
        createdAt: nowIso,
      };
      if (matchIdx >= 0) {
        existing[matchIdx] = entry;
      } else {
        existing.unshift(entry);
        added++;
      }
    }

    return {
      nextDb: {
        ...db,
        dailyFeedback: existing,
        settings: {
          ...db.settings,
          lastSyncAt: nowIso,
          lastSyncStatus: `Synced ${rows.length} rows (${added} new matched).`,
        },
      },
      syncedCount: added,
      status: 'ok',
    };
  } catch (err: any) {
    return {
      nextDb: {
        ...db,
        settings: {
          ...db.settings,
          lastSyncAt: nowIso,
          lastSyncStatus: `Offline or invalid Sheet JSON URL (${err?.message || 'network error'}). Local queue safe.`,
        },
      },
      syncedCount: 0,
      status: 'error',
    };
  }
}
