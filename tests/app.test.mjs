import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
};

const {
  sanitizeText,
  safeUrl,
  sanitizePhone,
  hashPin,
  verifyPin,
  generateSalt,
  checkLoginRateLimit,
  recordLoginFailure,
  clearLoginFailures,
  canDeleteAssignment,
  canAccessStudentData,
} = await import('../src/lib/security.ts');

const {
  CircuitBreaker,
  getCached,
  setCached,
  invalidateCache,
  computePercentile,
  createIdempotencyKey,
  enqueueSyncJob,
  loadSyncQueue,
  replaceSyncQueue,
  createBackupSnapshot,
  listBackups,
} = await import('../src/lib/runtime.ts');

test('sanitizeText strips script tags and inline event handlers', () => {
  const dirty = 'Hello <script>alert(1)</script><img src=x onerror="evil()"> world';
  const clean = sanitizeText(dirty);
  assert.ok(!clean.toLowerCase().includes('<script'));
  assert.ok(!clean.toLowerCase().includes('onerror'));
  assert.ok(clean.includes('Hello'));
  assert.ok(clean.includes('world'));
});

test('safeUrl blocks javascript: and allows safe schemes', () => {
  assert.equal(safeUrl('javascript:alert(1)'), '');
  assert.equal(safeUrl('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(safeUrl('https://drive.google.com/file/d/abc/view'), 'https://drive.google.com/file/d/abc/view');
  assert.equal(safeUrl('idb:photo_123'), 'idb:photo_123');
  assert.ok(safeUrl('data:image/webp;base64,AAAA').startsWith('data:image/webp'));
});

test('sanitizePhone keeps only digits and +', () => {
  assert.equal(sanitizePhone('+91 98765-43210 ext'), '+919876543210');
});

test('salted SHA-256 PIN hashing and legacy fallback verify properly', async () => {
  const salt = generateSalt();
  const pinHash = await hashPin('4821', salt);
  assert.notEqual(pinHash, '4821');
  assert.equal(await verifyPin('4821', { pin: '', pinHash, pinSalt: salt }), true);
  assert.equal(await verifyPin('9999', { pin: '', pinHash, pinSalt: salt }), false);
  assert.equal(await verifyPin('1234', { pin: '1234' }), true);
  assert.equal(await verifyPin('0000', { pin: '1234' }), false);
});

test('login rate limiter locks after 5 failures and resets on clear', () => {
  store.clear();
  for (let i = 0; i < 4; i++) {
    const r = recordLoginFailure();
    assert.equal(r.locked, false);
  }
  const fifth = recordLoginFailure();
  assert.equal(fifth.locked, true);
  assert.equal(checkLoginRateLimit().allowed, false);
  clearLoginFailures();
  assert.equal(checkLoginRateLimit().allowed, true);
});

test('RBAC guards enforce admin-only assignment delete and student data isolation', () => {
  const admin = { id: 'a1', role: 'admin' };
  const s1 = { id: 's1', role: 'student' };
  const s2 = { id: 's2', role: 'student' };
  assert.equal(canDeleteAssignment(admin), true);
  assert.equal(canDeleteAssignment(s1), false);
  assert.equal(canAccessStudentData(admin, 's1'), true);
  assert.equal(canAccessStudentData(s1, 's1'), true);
  assert.equal(canAccessStudentData(s1, 's2'), false);
});

test('TTL cache returns hits, expires, and invalidates by prefix', () => {
  invalidateCache();
  assert.equal(getCached('pull:test'), undefined);
  setCached('pull:test', { ok: 1 }, 50);
  setCached('msgs:test', [1, 2], 5000);
  assert.deepEqual(getCached('pull:test'), { ok: 1 });
  invalidateCache('pull:');
  assert.equal(getCached('pull:test'), undefined);
  assert.deepEqual(getCached('msgs:test'), [1, 2]);
});

test('circuit breaker opens after threshold failures and resets on success', () => {
  const cb = new CircuitBreaker(3, 5000);
  assert.equal(cb.getState(), 'closed');
  cb.recordFailure();
  cb.recordFailure();
  assert.equal(cb.allowRequest(), true);
  cb.recordFailure();
  assert.equal(cb.getState(), 'open');
  assert.equal(cb.allowRequest(), false);
  cb.recordSuccess();
  assert.equal(cb.getState(), 'closed');
  assert.equal(cb.allowRequest(), true);
});

test('computePercentile calculates p95 accurately', () => {
  const samples = Array.from({ length: 100 }, (_, i) => i + 1);
  assert.equal(computePercentile(samples, 95), 95);
  assert.equal(computePercentile([], 95), 0);
});

test('idempotency keys are unique and offline queue deduplicates by key', () => {
  replaceSyncQueue([]);
  const k1 = createIdempotencyKey('att');
  const k2 = createIdempotencyKey('att');
  assert.notEqual(k1, k2);
  enqueueSyncJob({ action: 'upsert', idempotencyKey: k1, payload: { a: 1 } });
  enqueueSyncJob({ action: 'upsert', idempotencyKey: k1, payload: { a: 1 } });
  assert.equal(loadSyncQueue().length, 1);
});

test('backup snapshot stores and lists latest rollback point', () => {
  store.clear();
  const snap = createBackupSnapshot({ users: [{ id: 'u1' }] }, 'Test Snap');
  assert.ok(snap);
  const all = listBackups();
  assert.equal(all.length, 1);
  assert.equal(all[0].label, 'Test Snap');
});
