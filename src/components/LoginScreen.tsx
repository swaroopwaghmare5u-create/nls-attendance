import React, { useState } from 'react';
import { ShieldCheck, GraduationCap, ArrowRight, UserPlus, HardDrive } from 'lucide-react';
import { Batch, User } from '../types';
import { NLSWordmark } from './NLSLogo';
import { defaultSkillsForStream } from '../lib/seed';
import { haptic, todayISO, uid } from '../lib/utils';
import {
  checkLoginRateLimit,
  clearLoginFailures,
  generateSalt,
  hashPin,
  recordLoginFailure,
  sanitizePhone,
  sanitizeText,
  verifyPin,
} from '../lib/security';

export function LoginScreen({
  batches,
  users,
  driveStatus,
  onLogin,
  onRegisterUser,
  onConnectDrive,
}: {
  batches: Batch[];
  users: User[];
  driveStatus: 'local' | 'live';
  onLogin: (user: User) => void;
  onRegisterUser: (user: User, skills?: ReturnType<typeof defaultSkillsForStream>) => void;
  onConnectDrive: (url: string) => Promise<{ ok: boolean; message: string }>;
}) {
  const [mode, setMode] = useState<'login' | 'signup' | 'drive'>('login');
  const [role, setRole] = useState<'student' | 'admin'>('student');
  const [batchId, setBatchId] = useState(batches[0]?.id || 'b_ites_1');

  // Login inputs
  const [identifier, setIdentifier] = useState('');
  const [pin, setPin] = useState('');

  // Signup inputs
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [rollNo, setRollNo] = useState('');
  const [area, setArea] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');

  // Google Drive connect
  const [driveUrl, setDriveUrl] = useState('');
  const [driveMsg, setDriveMsg] = useState('');
  const [connecting, setConnecting] = useState(false);

  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    haptic(14);
    setError('');
    const rl = checkLoginRateLimit();
    if (!rl.allowed) {
      setError(`Too many wrong PIN attempts. Please wait ${rl.waitSec}s and try again.`);
      return;
    }
    const idClean = sanitizeText(identifier, 64).toLowerCase();
    const cleanPin = pin.trim();

    if (!idClean || cleanPin.length !== 4) {
      setError('Enter your Mobile / Roll No. and your 4-digit PIN.');
      return;
    }

    if (role === 'student') {
      const candidate = users.find(
        (u) =>
          u.role === 'student' &&
          u.batchId === batchId &&
          (u.phone.toLowerCase() === idClean || u.rollNo.toLowerCase() === idClean)
      );
      if (!candidate || !(await verifyPin(cleanPin, candidate))) {
        const fail = recordLoginFailure();
        setError(
          fail.locked
            ? `Too many failed attempts. Locked for ${fail.waitSec}s.`
            : `Account or PIN did not match (${fail.remainingAttempts} tries left).`
        );
        return;
      }
      clearLoginFailures();
      onLogin(candidate);
    } else {
      const candidate = users.find(
        (u) =>
          u.role === 'admin' &&
          (u.phone.toLowerCase() === idClean || u.rollNo.toLowerCase() === idClean)
      );
      if (!candidate || !(await verifyPin(cleanPin, candidate))) {
        const fail = recordLoginFailure();
        setError(
          fail.locked
            ? `Too many failed attempts. Locked for ${fail.waitSec}s.`
            : `Trainer mobile / ID or PIN did not match (${fail.remainingAttempts} tries left).`
        );
        return;
      }
      clearLoginFailures();
      onLogin(candidate);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanName = sanitizeText(fullName, 80);
    const cleanPhone = sanitizePhone(phone);
    if (!cleanName || !cleanPhone) {
      setError('Please enter your Full Name and Mobile Number.');
      return;
    }
    if (newPin.length !== 4) {
      setError('Choose any 4 numbers as your PIN (example: 4821).');
      return;
    }
    if (newPin !== confirmPin) {
      setError('Both 4-digit PIN entries must match.');
      return;
    }
    const exists = users.find(
      (u) => u.phone === cleanPhone && u.role === role
    );
    if (exists) {
      setError('An account with this mobile number already exists. Please Login instead.');
      return;
    }

    const startDate = todayISO();
    const userId = uid(role === 'admin' ? 'trn' : 'stu');
    const selectedBatch = batches.find((b) => b.id === batchId) || batches[0];
    const salt = generateSalt();
    const pinHash = await hashPin(newPin, salt);

    const user: User = {
      id: userId,
      role,
      name: cleanName,
      rollNo:
        sanitizeText(rollNo, 32) ||
        (role === 'admin'
          ? `TRN-${String(users.filter((u) => u.role === 'admin').length + 1).padStart(2, '0')}`
          : `NLS-${selectedBatch?.stream === 'Logistics' ? 'LOG' : 'ITES'}-${cleanPhone.slice(-4)}`),
      phone: cleanPhone,
      pin: newPin,
      pinHash,
      pinSalt: salt,
      batchId: role === 'admin' ? 'all' : selectedBatch?.id || 'b_ites_1',
      area: sanitizeText(area, 80) || undefined,
      startDate,
    };

    const skills =
      role === 'student'
        ? defaultSkillsForStream(userId, selectedBatch?.stream || 'ITES', startDate)
        : undefined;

    haptic(18);
    onRegisterUser(user, skills);
  };

  const handleConnectDrive = async (e: React.FormEvent) => {
    e.preventDefault();
    setDriveMsg('');
    setConnecting(true);
    try {
      const res = await onConnectDrive(driveUrl.trim());
      setDriveMsg(res.message);
      if (res.ok) setTimeout(() => setMode('login'), 900);
    } finally {
      setConnecting(false);
    }
  };

  return (
    <div className="nls-light-shell min-h-screen bg-[#FFFFFF] text-[#1B1A1D] flex flex-col justify-between px-5 py-6 max-w-[460px] mx-auto">
      <div className="flex items-center justify-between">
        <NLSWordmark className="h-9 w-auto" />
      </div>

      <div className="my-5 nls-slide-up">
        <div className="flex items-center gap-3 mb-4">
          <img src="./icon-192.png?v=2" alt="NLS Attendance" className="w-13 h-13 rounded-2xl border border-[#1F1F26]" />
          <div>
            <h1 className="text-lg font-bold tracking-tight">Navjeevan Lokvikas Sanstha</h1>
            <p className="text-xs text-[#8E8E98]">NLS Attendance</p>
          </div>
        </div>

        {/* Sync Setup */}
        {mode === 'drive' && (
          <form onSubmit={handleConnectDrive} className="space-y-3 bg-[#0B0B0D] border border-[#1F1F26] rounded-3xl p-4">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-[#34D399]" />
              Connect NLS Sync
            </h2>
            <p className="text-[11.5px] text-[#8E8E98] leading-relaxed">
              Paste the sync Web App URL to enable live chats, PDFs, photos, and attendance across all phones.
            </p>
            <input
              type="url"
              required
              value={driveUrl}
              onChange={(e) => setDriveUrl(e.target.value)}
              placeholder="Paste sync web app URL..."
              className="w-full h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-xs focus:outline-none focus:border-[#34D399]"
            />
            {driveMsg && (
              <div className="text-xs text-[#BAE6FD] bg-[#12202E] border border-[#38BDF8]/40 rounded-xl px-3 py-2">
                {driveMsg}
              </div>
            )}
            <button
              type="submit"
              disabled={connecting}
              className="tap w-full h-11 rounded-xl nls-grad-bg text-white font-bold text-xs disabled:opacity-50"
            >
              {connecting ? 'Connecting...' : 'Save & Connect'}
            </button>
            <button type="button" onClick={() => setMode('login')} className="w-full py-1 text-xs text-[#8E8E98]">
              Back to Login
            </button>
          </form>
        )}

        {/* Login / Create New Account Tabs */}
        {mode !== 'drive' && (
          <>
            <div className="grid grid-cols-2 p-1 rounded-2xl bg-[#0B0B0D] border border-[#1F1F26] mb-3">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`py-2.5 rounded-xl text-xs font-bold ${
                  mode === 'login' ? 'nls-grad-bg text-white' : 'text-[#8E8E98]'
                }`}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError('');
                }}
                className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1 ${
                  mode === 'signup' ? 'nls-grad-bg text-white' : 'text-[#8E8E98]'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                Create New Account
              </button>
            </div>

            {/* Role Toggle (Student / Trainer) */}
            <div className="grid grid-cols-2 p-1 rounded-2xl bg-[#0B0B0D] border border-[#1F1F26] mb-3">
              <button
                type="button"
                onClick={() => {
                  setRole('student');
                  setError('');
                }}
                className={`py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 ${
                  role === 'student' ? 'bg-[#181820] text-[#F5F5F7] border border-[#2B2B38]' : 'text-[#8E8E98]'
                }`}
              >
                <GraduationCap className="w-4 h-4 text-[#38BDF8]" />
                Student
              </button>
              <button
                type="button"
                onClick={() => {
                  setRole('admin');
                  setError('');
                }}
                className={`py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 ${
                  role === 'admin' ? 'bg-[#181820] text-[#F5F5F7] border border-[#2B2B38]' : 'text-[#8E8E98]'
                }`}
              >
                <ShieldCheck className="w-4 h-4 text-[#EC4899]" />
                Trainer / Admin
              </button>
            </div>

            {/* LOGIN FORM */}
            {mode === 'login' && (
              <form onSubmit={handleLogin} className="space-y-3 bg-[#0B0B0D] border border-[#1F1F26] rounded-3xl p-4">
                {role === 'student' && (
                  <div>
                    <label className="block text-xs text-[#8E8E98] mb-1 font-medium">Select Batch</label>
                    <select
                      value={batchId}
                      onChange={(e) => setBatchId(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-sm text-[#F5F5F7] focus:outline-none focus:border-[#8B5CF6]"
                    >
                      {batches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.stream})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs text-[#8E8E98] mb-1 font-medium">
                    {role === 'student' ? 'Mobile Number / Roll No.' : 'Trainer Mobile / ID'}
                  </label>
                  <input
                    type="text"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={role === 'student' ? 'Enter mobile or roll no.' : 'Enter mobile or TRN-01'}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#121216] border border-[#1F1F26] text-sm focus:outline-none focus:border-[#8B5CF6]"
                  />
                </div>

                <div>
                  <label className="block text-xs text-[#8E8E98] mb-1 font-medium">
                    4-Digit PIN <span className="text-[10px] text-[#666672]">(your personal 4-number password)</span>
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="••••"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#121216] border border-[#1F1F26] text-lg tracking-[0.45em] focus:outline-none focus:border-[#8B5CF6]"
                  />
                </div>

                {error && (
                  <div className="text-xs text-[#FB7185] bg-[#260D14] border border-[#5B1D2C] rounded-xl px-3 py-2">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  className="tap w-full h-12 rounded-xl nls-grad-bg text-white font-bold text-sm flex items-center justify-center gap-2"
                >
                  Login
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}

            {/* CREATE NEW ACCOUNT FORM */}
            {mode === 'signup' && (
              <form onSubmit={handleSignup} className="space-y-2.5 bg-[#0B0B0D] border border-[#1F1F26] rounded-3xl p-4">
                {role === 'student' && (
                  <select
                    value={batchId}
                    onChange={(e) => setBatchId(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-sm text-[#F5F5F7] focus:outline-none focus:border-[#8B5CF6]"
                  >
                    {batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.stream})
                      </option>
                    ))}
                  </select>
                )}

                <input
                  required
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Full Name"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#121216] border border-[#1F1F26] text-sm focus:outline-none focus:border-[#8B5CF6]"
                />

                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Mobile Number"
                    className="h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-sm focus:outline-none focus:border-[#8B5CF6]"
                  />
                  <input
                    type="text"
                    value={rollNo}
                    onChange={(e) => setRollNo(e.target.value)}
                    placeholder={role === 'admin' ? 'ID (optional)' : 'Roll No (optional)'}
                    className="h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-sm focus:outline-none focus:border-[#8B5CF6]"
                  />
                </div>

                {role === 'student' && (
                  <input
                    type="text"
                    value={area}
                    onChange={(e) => setArea(e.target.value)}
                    placeholder="Area / City (optional, for CV)"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#121216] border border-[#1F1F26] text-sm focus:outline-none focus:border-[#8B5CF6]"
                  />
                )}

                <div>
                  <label className="block text-[10.5px] text-[#8E8E98] mb-1">
                    Set Your 4-Digit PIN (any 4 numbers you remember, e.g. 4821)
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      required
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={newPin}
                      onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="Choose PIN"
                      className="h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-sm tracking-[0.3em] focus:outline-none focus:border-[#8B5CF6]"
                    />
                    <input
                      required
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={confirmPin}
                      onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="Repeat PIN"
                      className="h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-sm tracking-[0.3em] focus:outline-none focus:border-[#8B5CF6]"
                    />
                  </div>
                </div>

                {error && (
                  <div className="text-xs text-[#FB7185] bg-[#260D14] border border-[#5B1D2C] rounded-xl px-3 py-2">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  className="tap w-full h-12 rounded-xl nls-grad-bg text-white font-bold text-sm flex items-center justify-center gap-2"
                >
                  Create {role === 'admin' ? 'Trainer' : 'Student'} Account
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}
          </>
        )}
      </div>

      <div className="text-center text-[11px] text-[#8E8E98] tracking-wide">
        Navjeevan Lokvikas Sanstha
      </div>
    </div>
  );
}
