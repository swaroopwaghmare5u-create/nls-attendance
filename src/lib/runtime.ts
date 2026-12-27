/**
 * NLS Production Runtime Utilities
 * --------------------------------
 * Lightweight, zero-dependency helpers tailored for low-end Android phones
 * and Google Apps Script backends:
 *  - TTL in-memory response cache (client-side Redis-style fast reads)
 *  - fetchWithTimeout (AbortController timeouts)
 *  - Circuit breaker (prevents request storms when backend is slow/down)
 *  - Idempotency keys (prevents duplicate attendance/message writes on flaky 4G)
 *  - Offline background write queue (persisted in localStorage)
 *  - Structured logging ring buffer + p95 API latency metrics
 *  - Automated local backup snapshots & rollback
 */

export type LogLevel = 'INFO' | 'WARN' | 'ERROR';

export interface StructuredLogEntry {
  ts: string;
  level: LogLevel;
  scope: string;
  msg: string;
  meta?: Record<string, string | number | boolean>;
}

const LOG_BUFFER_MAX = 80;
const LATENCY_BUFFER_MAX = 60;
const QUEUE_STORAGE_KEY = 'nls_offline_job_queue_v1';
const BACKUP_STORAGE_KEY = 'nls_auto_backups_v1';
const MAX_BACKUPS = 3;

const logBuffer: StructuredLogEntry[] = [];
const latencySamplesMs: number[] = [];
let cacheHits = 0;
let cacheMisses = 0;
let errorCount = 0;

export function logEvent(
  level: LogLevel,
  scope: string,
  msg: string,
  meta?: Record<string, string | number | boolean>
): void {
  const entry: StructuredLogEntry = {
    ts: new Date().toISOString(),
    level,
    scope,
    msg,
    meta,
  };
  logBuffer.push(entry);
  if (logBuffer.length > LOG_BUFFER_MAX) logBuffer.shift();
  if (level === 'ERROR') errorCount += 1;

  if (typeof import.meta !== 'undefined' && (import.meta as any).env?.DEV) {
    const fn = level === 'ERROR' ? console.error : level === 'WARN' ? console.warn : console.info;
    fn(`[${entry.scope}] ${entry.msg}`, entry.meta || '');
  }
}

export function getRecentLogs(limit = 20): StructuredLogEntry[] {
  return logBuffer.slice(-limit).reverse();
}

export function recordApiLatency(ms: number): void {
  if (!Number.isFinite(ms) || ms < 0) return;
  latencySamplesMs.push(Math.round(ms));
  if (latencySamplesMs.length > LATENCY_BUFFER_MAX) latencySamplesMs.shift();
}

export function computePercentile(samples: number[], p: number): number {
  if (samples.length === 0) return 0;
  const sorted = [...samples].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

// ---------------------------------------------------------------------------
// 1. TTL In-Memory Cache (Redis-style instant client reads)
// ---------------------------------------------------------------------------
interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const memCache = new Map<string, CacheEntry<any>>();

export function getCached<T>(key: string): T | undefined {
  const hit = memCache.get(key);
  if (!hit) {
    cacheMisses += 1;
    return undefined;
  }
  if (Date.now() > hit.expiresAt) {
    memCache.delete(key);
    cacheMisses += 1;
    return undefined;
  }
  cacheHits += 1;
  return hit.value as T;
}

export function setCached<T>(key: string, value: T, ttlMs: number): void {
  memCache.set(key, { value, expiresAt: Date.now() + Math.max(100, ttlMs) });
}

export function invalidateCache(prefix = ''): void {
  if (!prefix) {
    memCache.clear();
    return;
  }
  for (const key of Array.from(memCache.keys())) {
    if (key.startsWith(prefix)) memCache.delete(key);
  }
}

// ---------------------------------------------------------------------------
// 2. Circuit Breaker (Closed -> Open -> Half-Open)
// ---------------------------------------------------------------------------
export type CircuitState = 'closed' | 'open' | 'half-open';

export class CircuitBreaker {
  private failures = 0;
  private openedAt = 0;
  private readonly threshold: number;
  private readonly cooldownMs: number;

  constructor(threshold = 3, cooldownMs = 20000) {
    this.threshold = threshold;
    this.cooldownMs = cooldownMs;
  }

  getState(): CircuitState {
    if (this.failures < this.threshold) return 'closed';
    if (Date.now() - this.openedAt >= this.cooldownMs) return 'half-open';
    return 'open';
  }

  allowRequest(): boolean {
    return this.getState() !== 'open';
  }

  recordSuccess(): void {
    this.failures = 0;
    this.openedAt = 0;
  }

  recordFailure(): void {
    this.failures += 1;
    if (this.failures >= this.threshold) {
      this.openedAt = Date.now();
    }
  }

  remainingCooldownSec(): number {
    if (this.getState() !== 'open') return 0;
    return Math.max(1, Math.ceil((this.cooldownMs - (Date.now() - this.openedAt)) / 1000));
  }
}

export const syncCircuit = new CircuitBreaker(3, 20000);

// ---------------------------------------------------------------------------
// 3. fetchWithTimeout (prevents indefinite hangs on slow 4G / captive portals)
// ---------------------------------------------------------------------------
export async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 12000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - start;
    recordApiLatency(elapsed);
    return res;
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// 4. Idempotency Keys
// ---------------------------------------------------------------------------
export function createIdempotencyKey(prefix = 'op'): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 12)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

// ---------------------------------------------------------------------------
// 5. Offline Background Job Queue (persisted in localStorage)
// ---------------------------------------------------------------------------
export interface QueuedSyncJob {
  id: string;
  idempotencyKey: string;
  action: 'upsert' | 'batch_upsert' | 'delete';
  payload: Record<string, any>;
  createdAt: string;
  attempts: number;
}

export function loadSyncQueue(): QueuedSyncJob[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveSyncQueue(queue: QueuedSyncJob[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(queue.slice(-80)));
  } catch {
    // ignore storage quota errors
  }
}

export function enqueueSyncJob(job: Omit<QueuedSyncJob, 'id' | 'createdAt' | 'attempts'>): void {
  const queue = loadSyncQueue();
  if (queue.some((q) => q.idempotencyKey === job.idempotencyKey)) return;
  queue.push({
    ...job,
    id: `job_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
    attempts: 0,
  });
  saveSyncQueue(queue);
  logEvent('INFO', 'queue', 'Queued offline write', { action: job.action, size: queue.length });
}

export function replaceSyncQueue(queue: QueuedSyncJob[]): void {
  saveSyncQueue(queue);
}

// ---------------------------------------------------------------------------
// 6. Automated Local Backup Snapshots & Rollback
// ---------------------------------------------------------------------------
export interface BackupSnapshot {
  id: string;
  createdAt: string;
  label: string;
  sizeKB: number;
  data: string;
}

export function listBackups(): BackupSnapshot[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(BACKUP_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function createBackupSnapshot(dbObj: unknown, label = 'Auto backup'): BackupSnapshot | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const data = JSON.stringify(dbObj);
    const sizeKB = Math.max(1, Math.round(data.length / 1024));
    if (sizeKB > 1500) {
      logEvent('WARN', 'backup', 'Skipped oversized local snapshot', { sizeKB });
      return null;
    }
    const snap: BackupSnapshot = {
      id: `bk_${Date.now().toString(36)}`,
      createdAt: new Date().toISOString(),
      label,
      sizeKB,
      data,
    };
    const prev = listBackups();
    const next = [snap, ...prev].slice(0, MAX_BACKUPS);
    localStorage.setItem(BACKUP_STORAGE_KEY, JSON.stringify(next));
    logEvent('INFO', 'backup', 'Snapshot saved', { label, sizeKB });
    return snap;
  } catch {
    return null;
  }
}

export function downloadJsonBackup(dbObj: unknown, filenamePrefix = 'nls-backup'): void {
  if (typeof document === 'undefined') return;
  const json = JSON.stringify(dbObj, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------------------------------------------------------------------------
// 7. Live Reliability Metrics Snapshot
// ---------------------------------------------------------------------------
export interface RuntimeMetrics {
  sampleCount: number;
  avgMs: number;
  p95Ms: number;
  cacheHits: number;
  cacheMisses: number;
  cacheHitPct: number;
  errorCount: number;
  queueSize: number;
  circuitState: CircuitState;
  backupCount: number;
}

export function getRuntimeMetrics(): RuntimeMetrics {
  const totalLookups = cacheHits + cacheMisses;
  const avgMs =
    latencySamplesMs.length > 0
      ? Math.round(latencySamplesMs.reduce((a, b) => a + b, 0) / latencySamplesMs.length)
      : 0;
  return {
    sampleCount: latencySamplesMs.length,
    avgMs,
    p95Ms: computePercentile(latencySamplesMs, 95),
    cacheHits,
    cacheMisses,
    cacheHitPct: totalLookups > 0 ? Math.round((cacheHits / totalLookups) * 100) : 0,
    errorCount,
    queueSize: loadSyncQueue().length,
    circuitState: syncCircuit.getState(),
    backupCount: listBackups().length,
  };
}
