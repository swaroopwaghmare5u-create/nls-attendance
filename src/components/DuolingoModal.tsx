import React, { useEffect, useRef, useState } from 'react';
import { X, Flame, ExternalLink, Image as ImageIcon, CheckCircle2, Zap, Clock } from 'lucide-react';
import { DuolingoLog, User } from '../types';
import { compressImage, formatShortDate, haptic, todayISO, uid } from '../lib/utils';
import { saveMediaBlob } from '../lib/db';
import { MediaImg } from './MediaImg';

export function DuolingoModal({
  open,
  user,
  logs,
  onClose,
  onSaveLog,
}: {
  open: boolean;
  user: User;
  logs: DuolingoLog[];
  onClose: () => void;
  onSaveLog: (log: DuolingoLog) => void;
}) {
  const today = todayISO();
  const myLogs = logs
    .filter((l) => l.studentId === user.id)
    .sort((a, b) => b.date.localeCompare(a.date));
  const todayLog = myLogs.find((l) => l.date === today);
  const latestStreak = myLogs[0]?.streakDays || 0;
  const weekMinutes = myLogs.slice(0, 7).reduce((s, l) => s + l.minutes, 0);
  const totalXp = myLogs.reduce((s, l) => s + l.xp, 0);

  const [minutes, setMinutes] = useState(todayLog?.minutes || 15);
  const [xp, setXp] = useState(todayLog?.xp || 40);
  const [streakDays, setStreakDays] = useState(todayLog?.streakDays || latestStreak + (todayLog ? 0 : 1));
  const [lessonNote, setLessonNote] = useState(todayLog?.lessonNote || '');
  const [screenshot, setScreenshot] = useState<string | undefined>(todayLog?.screenshotUrl);
  const [msg, setMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setMinutes(todayLog?.minutes || 15);
    setXp(todayLog?.xp || 40);
    setStreakDays(todayLog?.streakDays || latestStreak + (todayLog ? 0 : 1));
    setLessonNote(todayLog?.lessonNote || '');
    setScreenshot(todayLog?.screenshotUrl);
    setMsg('');
  }, [open, user.id, todayLog?.id, todayLog?.createdAt]);

  if (!open) return null;

  const handleScreenshot = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const comp = await compressImage(file, 960, 160);
      const ref = await saveMediaBlob(`duo_${uid('s')}`, comp.dataUrl);
      setScreenshot(ref);
      setMsg(`Screenshot attached (${comp.sizeKB} KB)`);
    } catch {
      setMsg('Could not read screenshot.');
    } finally {
      e.target.value = '';
    }
  };

  const quickLog = () => {
    const log: DuolingoLog = {
      id: todayLog?.id || uid('duo'),
      studentId: user.id,
      date: today,
      minutes: 15,
      xp: 45,
      streakDays: todayLog ? todayLog.streakDays : latestStreak + 1,
      lessonNote: 'Quick daily English practice',
      screenshotUrl: screenshot,
      createdAt: new Date().toISOString(),
    };
    onSaveLog(log);
    haptic(18);
    setMsg('Logged +15 min Duolingo practice for today!');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const log: DuolingoLog = {
      id: todayLog?.id || uid('duo'),
      studentId: user.id,
      date: today,
      minutes: Math.max(1, Number(minutes) || 15),
      xp: Math.max(0, Number(xp) || 0),
      streakDays: Math.max(1, Number(streakDays) || 1),
      lessonNote: lessonNote.trim(),
      screenshotUrl: screenshot,
      createdAt: new Date().toISOString(),
    };
    onSaveLog(log);
    haptic(18);
    setMsg('Duolingo progress saved! Keep your English streak alive.');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/92 flex items-end sm:items-center justify-center p-2 nls-fade-in">
      <div className="w-full max-w-[460px] max-h-[92vh] overflow-y-auto bg-[#0B0B0D] border border-[#1F1F26] rounded-3xl p-4 space-y-4 nls-slide-up">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-2xl bg-[#58CC02] flex items-center justify-center text-black font-black text-lg">
              🦉
            </span>
            <div>
              <h3 className="text-base font-extrabold">Duolingo English Tracker</h3>
              <p className="text-[11px] text-[#8E8E98]">Daily speaking & listening practice</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="tap w-9 h-9 rounded-full bg-[#16161E] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-3 gap-2">
          <div className="p-3 rounded-2xl bg-[#101C0A] border border-[#58CC02]/35 text-center">
            <Flame className="w-4 h-4 text-[#FF9600] mx-auto mb-0.5" />
            <div className="text-lg font-extrabold text-[#58CC02]">{todayLog?.streakDays || latestStreak}d</div>
            <div className="text-[10px] text-[#A1A1AA]">Streak</div>
          </div>
          <div className="p-3 rounded-2xl bg-[#121216] border border-[#1F1F26] text-center">
            <Clock className="w-4 h-4 text-[#38BDF8] mx-auto mb-0.5" />
            <div className="text-lg font-extrabold">{weekMinutes}m</div>
            <div className="text-[10px] text-[#A1A1AA]">7-Day Mins</div>
          </div>
          <div className="p-3 rounded-2xl bg-[#121216] border border-[#1F1F26] text-center">
            <Zap className="w-4 h-4 text-[#FBBF24] mx-auto mb-0.5" />
            <div className="text-lg font-extrabold">{totalXp}</div>
            <div className="text-[10px] text-[#A1A1AA]">Total XP</div>
          </div>
        </div>

        {/* 1-Tap Launch & Quick Done */}
        <div className="grid grid-cols-2 gap-2">
          <a
            href="https://www.duolingo.com/learn"
            target="_blank"
            rel="noreferrer"
            className="tap h-11 rounded-2xl bg-[#58CC02] text-[#0B1B05] font-extrabold text-xs flex items-center justify-center gap-1.5"
          >
            <ExternalLink className="w-4 h-4" />
            Open Duolingo
          </a>
          <button
            type="button"
            onClick={quickLog}
            className="tap h-11 rounded-2xl bg-[#162610] border border-[#58CC02]/50 text-[#7CE02E] font-bold text-xs"
          >
            +15 min Done Today
          </button>
        </div>

        {msg && (
          <div className="flex items-center gap-2 p-2.5 rounded-xl bg-[#081F17] border border-[#10B981]/40 text-xs text-[#6EE7B7]">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{msg}</span>
          </div>
        )}

        {/* Detailed Log Form */}
        <form onSubmit={handleSubmit} className="space-y-3 p-3.5 rounded-2xl bg-[#121216] border border-[#1F1F26]">
          <div className="text-xs font-bold text-[#F5F5F7]">Log Today's Practice</div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[10px] text-[#8E8E98] mb-1">Minutes</label>
              <input
                type="number"
                min={1}
                value={minutes}
                onChange={(e) => setMinutes(Number(e.target.value))}
                className="w-full h-10 px-2.5 rounded-xl bg-[#0B0B0D] border border-[#1F1F26] text-sm font-bold"
              />
            </div>
            <div>
              <label className="block text-[10px] text-[#8E8E98] mb-1">XP Earned</label>
              <input
                type="number"
                min={0}
                value={xp}
                onChange={(e) => setXp(Number(e.target.value))}
                className="w-full h-10 px-2.5 rounded-xl bg-[#0B0B0D] border border-[#1F1F26] text-sm font-bold"
              />
            </div>
            <div>
              <label className="block text-[10px] text-[#8E8E98] mb-1">Day Streak</label>
              <input
                type="number"
                min={1}
                value={streakDays}
                onChange={(e) => setStreakDays(Number(e.target.value))}
                className="w-full h-10 px-2.5 rounded-xl bg-[#0B0B0D] border border-[#1F1F26] text-sm font-bold"
              />
            </div>
          </div>
          <input
            type="text"
            value={lessonNote}
            onChange={(e) => setLessonNote(e.target.value)}
            placeholder="Lesson / Unit completed (e.g. Unit 2 Greetings)"
            className="w-full h-10 px-3 rounded-xl bg-[#0B0B0D] border border-[#1F1F26] text-xs"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="tap w-full h-10 rounded-xl bg-[#0B0B0D] border border-dashed border-[#58CC02]/45 text-xs font-semibold text-[#7CE02E] flex items-center justify-center gap-1.5"
          >
            <ImageIcon className="w-3.5 h-3.5" />
            {screenshot ? 'Replace Streak Screenshot' : 'Optional: Add Streak Screenshot'}
          </button>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleScreenshot} />
          {screenshot && (
            <MediaImg src={screenshot} alt="Duolingo streak" className="w-full max-h-40 object-contain rounded-xl bg-black" />
          )}
          <button
            type="submit"
            className="tap w-full h-11 rounded-xl nls-grad-bg text-white font-bold text-xs"
          >
            Save Duolingo Log
          </button>
        </form>

        {/* Recent History */}
        {myLogs.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-xs font-bold text-[#8E8E98]">Recent Practice Log</div>
            {myLogs.slice(0, 5).map((l) => (
              <div
                key={l.id}
                className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#121216] border border-[#1F1F26] text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-[#F5F5F7]">
                    {formatShortDate(l.date)} • {l.minutes} min • {l.xp} XP
                  </div>
                  {l.lessonNote && <div className="text-[10.5px] text-[#8E8E98] truncate">{l.lessonNote}</div>}
                </div>
                <span className="shrink-0 text-[11px] font-bold text-[#58CC02]">🔥 {l.streakDays}d</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
