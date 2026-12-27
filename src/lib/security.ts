/**
 * NLS Security Utilities
 * ----------------------
 * Implements practical browser/Android-native security hardening:
 *  - Salted SHA-256 PIN hashing via WebCrypto (with legacy plaintext fallback
 *    for seamless migration without locking out existing students)
 *  - Client-side login rate limiting (prevents PIN brute-force guessing)
 *  - Input sanitization & XSS-safe URL validation
 *  - Role-Based Access Control (RBAC) helpers
 */

import type { User } from '../types';

const RATE_LIMIT_KEY = 'nls_login_rate_limit_v1';
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 30_000;

export function generateSalt(bytes = 12): string {
  const arr = new Uint8Array(bytes);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Pure WebCrypto salted SHA-256 hash (works in Android WebView, iOS Safari, Chrome, and Node 20+).
 */
export async function hashPin(pin: string, salt: string): Promise<string> {
  const clean = String(pin || '').trim();
  const payload = `nls_v1:${salt}:${clean}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const enc = new TextEncoder().encode(payload);
    const digest = await crypto.subtle.digest('SHA-256', enc);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Safe deterministic fallback if subtle crypto is unavailable in legacy HTTP context
  let h = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    h ^= payload.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv_${(h >>> 0).toString(16).padStart(8, '0')}`;
}

export async function verifyPin(
  inputPin: string,
  user: Pick<User, 'pin' | 'pinHash' | 'pinSalt'>
): Promise<boolean> {
  const clean = String(inputPin || '').trim();
  if (!clean) return false;
  if (user.pinHash && user.pinSalt) {
    const computed = await hashPin(clean, user.pinSalt);
    return computed === user.pinHash;
  }
  return String(user.pin || '').trim() === clean;
}

// ---------------------------------------------------------------------------
// Login Rate Limiter (5 failed attempts -> 30s lockout)
// ---------------------------------------------------------------------------
interface RateLimitState {
  attempts: number;
  lockedUntil: number;
}

function readRateLimit(): RateLimitState {
  if (typeof localStorage === 'undefined') return { attempts: 0, lockedUntil: 0 };
  try {
    const raw = localStorage.getItem(RATE_LIMIT_KEY);
    if (!raw) return { attempts: 0, lockedUntil: 0 };
    const parsed = JSON.parse(raw);
    return {
      attempts: Number(parsed?.attempts) || 0,
      lockedUntil: Number(parsed?.lockedUntil) || 0,
    };
  } catch {
    return { attempts: 0, lockedUntil: 0 };
  }
}

function writeRateLimit(state: RateLimitState): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(RATE_LIMIT_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function checkLoginRateLimit(): { allowed: boolean; waitSec: number; remainingAttempts: number } {
  const state = readRateLimit();
  const now = Date.now();
  if (state.lockedUntil > now) {
    return {
      allowed: false,
      waitSec: Math.ceil((state.lockedUntil - now) / 1000),
      remainingAttempts: 0,
    };
  }
  if (state.lockedUntil > 0 && state.lockedUntil <= now) {
    writeRateLimit({ attempts: 0, lockedUntil: 0 });
    return { allowed: true, waitSec: 0, remainingAttempts: MAX_FAILED_ATTEMPTS };
  }
  return {
    allowed: true,
    waitSec: 0,
    remainingAttempts: Math.max(0, MAX_FAILED_ATTEMPTS - state.attempts),
  };
}

export function recordLoginFailure(): { locked: boolean; waitSec: number; remainingAttempts: number } {
  const state = readRateLimit();
  const attempts = state.attempts + 1;
  if (attempts >= MAX_FAILED_ATTEMPTS) {
    const lockedUntil = Date.now() + LOCKOUT_MS;
    writeRateLimit({ attempts, lockedUntil });
    return { locked: true, waitSec: Math.ceil(LOCKOUT_MS / 1000), remainingAttempts: 0 };
  }
  writeRateLimit({ attempts, lockedUntil: 0 });
  return { locked: false, waitSec: 0, remainingAttempts: MAX_FAILED_ATTEMPTS - attempts };
}

export function clearLoginFailures(): void {
  writeRateLimit({ attempts: 0, lockedUntil: 0 });
}

// ---------------------------------------------------------------------------
// Input Sanitization & XSS-Safe URL Validator
// ---------------------------------------------------------------------------
export function sanitizeText(raw: string, maxLen = 4000): string {
  return String(raw || '')
    // Remove invisible control chars except newline/tab
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    // Strip raw <script>...</script> blocks
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    // Strip inline HTML event handlers like onerror=
    .replace(/\son\w+\s*=\s*(['"]).*?\1/gi, '')
    .trim()
    .slice(0, maxLen);
}

export function safeUrl(rawUrl?: string): string {
  const clean = String(rawUrl || '').trim();
  if (!clean) return '';
  if (clean.startsWith('idb:')) return clean;
  if (clean.startsWith('data:image/') || clean.startsWith('data:application/pdf') || clean.startsWith('data:audio/')) {
    return clean;
  }
  try {
    const u = new URL(clean);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
    return '';
  } catch {
    return '';
  }
}

export function sanitizePhone(raw: string): string {
  return String(raw || '').replace(/[^\d+]/g, '').slice(0, 15);
}

// ---------------------------------------------------------------------------
// Role-Based Access Control (RBAC) Guards
// ---------------------------------------------------------------------------
export function isAdminUser(user?: Pick<User, 'role'> | null): boolean {
  return Boolean(user && user.role === 'admin');
}

export function canDeleteAssignment(user?: Pick<User, 'role'> | null): boolean {
  return isAdminUser(user);
}

export function canAccessStudentData(
  actor: Pick<User, 'id' | 'role'> | null | undefined,
  targetStudentId: string
): boolean {
  if (!actor) return false;
  if (actor.role === 'admin') return true;
  return actor.id === targetStudentId;
}
