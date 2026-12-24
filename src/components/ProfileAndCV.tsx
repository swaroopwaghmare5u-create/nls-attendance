import React, { useState } from 'react';
import {
  FileBadge2,
  MessageSquareText,
  BookOpen,
  Flame,
  LogOut,
  X,
  Phone,
  MapPin,
  Calendar,
  Award,
  TrendingUp,
  BookMarked,
  Moon,
  Sun,
} from 'lucide-react';
import {
  AttendanceRecord,
  Batch,
  DailyFeedback,
  DuolingoLog,
  SkillRecord,
  StudyResource,
  Submission,
  SyllabusModule,
  SyllabusProgressItem,
  User,
} from '../types';
import { haptic, todayISO } from '../lib/utils';

export function ProfileAndCV({
  user,
  batch,
  attendance,
  submissions,
  feedback,
  resources,
  skills,
  syllabus,
  syllabusProgress,
  duolingoLogs,
  darkMode,
  onToggleDarkMode,
  onOpenFeedback,
  onOpenCv,
  onOpenDuolingo,
  onOpenSkills,
  onOpenNotebook,
  onLogout,
}: {
  user: User;
  batch?: Batch;
  attendance: AttendanceRecord[];
  submissions: Submission[];
  feedback: DailyFeedback[];
  resources: StudyResource[];
  skills: SkillRecord[];
  syllabus: SyllabusModule[];
  syllabusProgress: SyllabusProgressItem[];
  duolingoLogs: DuolingoLog[];
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenFeedback: () => void;
  onOpenCv: () => void;
  onOpenDuolingo: () => void;
  onOpenSkills: () => void;
  onOpenNotebook: () => void;
  onLogout: () => void;
}) {
  const [activeResource, setActiveResource] = useState<StudyResource | null>(null);

  const today = todayISO();
  const myAtt = attendance.filter((a) => a.studentId === user.id);
  const presentDays = myAtt.filter((a) => a.status === 'present' || a.status === 'late').length;
  const attPct = myAtt.length ? Math.round((presentDays / myAtt.length) * 100) : 0;
  const checkedSubs = submissions.filter((s) => s.studentId === user.id && s.status === 'checked').length;
  const hasTodayFeedback = feedback.some((f) => f.studentId === user.id && f.date === today);

  const myDuo = duolingoLogs.filter((l) => l.studentId === user.id).sort((a, b) => b.date.localeCompare(a.date));
  const duoStreak = myDuo[0]?.streakDays || 0;
  const duoToday = myDuo.some((l) => l.date === today);

  // Current week Monday → Saturday ONLY (6 days, Sundays removed!)
  const weekMonSat = (() => {
    const now = new Date();
    const istNow = new Date(now.getTime() + 330 * 60000);
    const dayIdx = istNow.getUTCDay(); // 0=Sun, 1=Mon...6=Sat
    const diffToMon = dayIdx === 0 ? -6 : 1 - dayIdx;
    const monday = new Date(istNow.getTime() + diffToMon * 86400000);
    const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return labels.map((label, i) => {
      const d = new Date(monday.getTime() + i * 86400000);
      return { iso: d.toISOString().slice(0, 10), dayLabel: label };
    });
  })();

  // Duolingo weekly goal = 15 min x 6 days (Mon-Sat) = 90 min
  const duoWeekMins = weekMonSat.reduce(
    (sum, d) => sum + (myDuo.find((l) => l.date === d.iso)?.minutes || 0),
    0
  );
  const duoPct = Math.min(100, Math.round((duoWeekMins / 90) * 100));

  // Skill Growth live averages
  const mySkills = skills.filter((s) => s.studentId === user.id);
  const avgStartSkill = mySkills.length
    ? Math.round(mySkills.reduce((sum, s) => sum + s.day1Pct, 0) / mySkills.length)
    : 20;
  const avgNowSkill = mySkills.length
    ? Math.round(mySkills.reduce((sum, s) => sum + s.currentPct, 0) / mySkills.length)
    : 20;
  const skillGain = Math.max(0, avgNowSkill - avgStartSkill);

  // EOD Feedback Mon-Sat consistency (6 days)
  const myFb = feedback.filter((f) => f.studentId === user.id);
  const fbWeekDone = weekMonSat.filter((d) => myFb.some((f) => f.date === d.iso)).length;
  const fbPct = Math.round((fbWeekDone / 6) * 100);

  const stream = batch?.stream === 'Logistics' ? 'Logistics' : 'ITES';
  const myMods = syllabus.filter((m) => m.stream === stream);
  const totalTopics = myMods.reduce((s, m) => s + m.subModules.length, 0);
  const doneTopics = syllabusProgress.filter((p) => p.studentId === user.id && p.completed).length;

  const streamResources = resources.filter((r) => r.stream === 'All' || !batch || r.stream === batch.stream);

  return (
    <div className="px-4 pt-2 pb-28 space-y-4 nls-fade-in">
      {/* Student ID Card */}
      <div className="rounded-3xl bg-[#0B0B0D] border border-[#1F1F26] overflow-hidden">
        <div className="h-1.5" style={{ background: 'linear-gradient(90deg, #D97757 0%, #F0A27F 100%)' }} />
        <div className="p-4 space-y-4">
          <div className="flex items-center gap-3.5">
            <div className="w-16 h-16 rounded-full p-[2.5px] nls-ring-gradient shrink-0">
              <div className="w-full h-full rounded-full bg-[#14141C] flex items-center justify-center text-lg font-extrabold text-[#F5F5F7]">
                {user.name
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((s) => s[0])
                  .join('')
                  .toUpperCase()}
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-lg font-extrabold text-[#F5F5F7] truncate">{user.name}</div>
              <div className="text-xs font-semibold text-[#A78BFA]">{batch?.name || 'NLS Student'}</div>
              <div className="text-[11px] text-[#8E8E98] mt-0.5">ID: {user.rollNo}</div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-[11px] text-[#A1A1AA] border-t border-[#18181F] pt-3">
            <div className="flex items-center gap-1 truncate">
              <Phone className="w-3 h-3 text-[#38BDF8] shrink-0" />
              <span className="truncate">{user.phone}</span>
            </div>
            <div className="flex items-center gap-1 truncate">
              <MapPin className="w-3 h-3 text-[#EC4899] shrink-0" />
              <span className="truncate">{user.area || 'Thane'}</span>
            </div>
            <div className="flex items-center gap-1 truncate">
              <Calendar className="w-3 h-3 text-[#34D399] shrink-0" />
              <span className="truncate">{user.startDate}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Auto-Generate CV CTA */}
      <button
        type="button"
        onClick={() => {
          haptic(14);
          onOpenCv();
        }}
        className="tap w-full p-4 rounded-3xl nls-grad-bg text-white flex items-center justify-between text-left"
      >
        <div className="flex items-center gap-3">
          <span className="w-11 h-11 rounded-2xl bg-black/25 flex items-center justify-center shrink-0">
            <FileBadge2 className="w-6 h-6" />
          </span>
          <div>
            <div className="text-sm font-extrabold">Auto-Generate My CV / Resume</div>
            <div className="text-[11px] opacity-90">Verified A4 white PDF with skills & attendance</div>
          </div>
        </div>
        <span className="text-xs font-bold bg-black/25 px-3 py-1.5 rounded-full">Open →</span>
      </button>

      {/* Streak & Progress Badges */}
      <div className="grid grid-cols-4 gap-2">
        <div className="p-2.5 rounded-2xl bg-[#0B0B0D] border border-[#1F1F26] text-center">
          <Flame className="w-4 h-4 text-[#F97316] mx-auto mb-1" />
          <div className="text-sm font-extrabold">{presentDays}d</div>
          <div className="text-[9.5px] text-[#8E8E98]">Attend</div>
        </div>
        <div className="p-2.5 rounded-2xl bg-[#0B0B0D] border border-[#1F1F26] text-center">
          <Award className="w-4 h-4 text-[#34D399] mx-auto mb-1" />
          <div className="text-sm font-extrabold">{attPct}%</div>
          <div className="text-[9.5px] text-[#8E8E98]">Rate</div>
        </div>
        <div className="p-2.5 rounded-2xl bg-[#0B0B0D] border border-[#1F1F26] text-center">
          <BookOpen className="w-4 h-4 text-[#38BDF8] mx-auto mb-1" />
          <div className="text-sm font-extrabold">
            {doneTopics}/{totalTopics}
          </div>
          <div className="text-[9.5px] text-[#8E8E98]">Syllabus</div>
        </div>
        <div className="p-2.5 rounded-2xl bg-[#0B0B0D] border border-[#1F1F26] text-center">
          <FileBadge2 className="w-4 h-4 text-[#A78BFA] mx-auto mb-1" />
          <div className="text-sm font-extrabold">{checkedSubs}</div>
          <div className="text-[9.5px] text-[#8E8E98]">Verified</div>
        </div>
      </div>

      {/* Shortcuts with Sweet Gradient Progress Graphics */}
      <div className="space-y-3">
        {/* 1. Duolingo English Tracker — Sweet Emerald → Lime Gradient Graphic */}
        <button
          type="button"
          onClick={onOpenDuolingo}
          className="tap w-full p-4 rounded-[24px] text-left space-y-3 relative overflow-hidden border border-[#58CC02]/25"
          style={{
            background: darkMode
              ? 'linear-gradient(135deg, #0D2011 0%, #0E1814 60%, #121216 100%)'
              : 'linear-gradient(135deg, #F3FBE9 0%, #E7F8EE 55%, #FFFFFF 100%)',
            boxShadow: '0 8px 24px -14px rgba(16, 185, 129, 0.25)',
          }}
        >
          <div className="flex items-center justify-between gap-2 relative z-10">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-[14px] bg-[#58CC02] flex items-center justify-center text-lg shadow-sm shrink-0">
                🦉
              </span>
              <div className="min-w-0">
                <div className="text-[14px] font-bold tracking-[-0.02em] text-[#F5F5F7]">
                  Duolingo English Tracker
                </div>
                <div className="text-[11px] text-[#8E8E98]">
                  {duoStreak}d streak • {duoWeekMins}/90 min (Mon–Sat)
                </div>
              </div>
            </div>
            <span
              className={`shrink-0 text-[10px] font-bold px-2.5 py-1 rounded-full ${
                duoToday ? 'bg-[#58CC02] text-white' : darkMode ? 'bg-[#1A2E14] text-[#7CE02E]' : 'bg-white text-[#2F7D0A] shadow-sm'
              }`}
            >
              {duoToday ? 'DONE' : `${duoPct}%`}
            </span>
          </div>

          <div className="space-y-2 relative z-10">
            <div className={`h-2.5 rounded-full overflow-hidden shadow-inner ${darkMode ? 'bg-black/35' : 'bg-white/90'}`}>
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${Math.max(duoWeekMins > 0 ? 6 : 0, duoPct)}%`,
                  background: 'linear-gradient(90deg, #58CC02 0%, #22C55E 55%, #10B981 100%)',
                }}
              />
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {weekMonSat.map((d) => {
                const done = myDuo.some((l) => l.date === d.iso);
                const isToday = d.iso === today;
                return (
                  <div key={d.iso} className="flex flex-col items-center gap-0.5">
                    <span
                      className={`w-full h-1.5 rounded-full ${isToday && !done ? 'ring-1 ring-[#58CC02]/70' : ''}`}
                      style={{
                        background: done
                          ? 'linear-gradient(90deg, #58CC02, #10B981)'
                          : darkMode
                          ? 'rgba(255,255,255,0.12)'
                          : 'rgba(27,26,29,0.08)',
                      }}
                    />
                    <span className={`text-[9px] font-semibold ${done ? (darkMode ? 'text-[#7CE02E]' : 'text-[#2F7D0A]') : 'text-[#8E8B95]'}`}>
                      {d.dayLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </button>

        {/* 2. Skill Growth Tracker */}
        <button
          type="button"
          onClick={onOpenSkills}
          className="tap w-full p-4 rounded-[24px] text-left space-y-3 relative overflow-hidden border border-[#D97757]/25"
          style={{
            background: darkMode
              ? 'linear-gradient(135deg, #241312 0%, #20121B 60%, #121216 100%)'
              : 'linear-gradient(135deg, #FFF5EF 0%, #FFF0F4 58%, #FFFFFF 100%)',
            boxShadow: '0 8px 24px -14px rgba(217, 119, 87, 0.25)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="w-10 h-10 rounded-[14px] flex items-center justify-center text-white shadow-sm shrink-0"
                style={{ background: 'linear-gradient(135deg, #D97757 0%, #EC4899 100%)' }}
              >
                <TrendingUp className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <div className="text-[14px] font-bold tracking-[-0.02em] text-[#F5F5F7]">
                  Skill Growth Tracker
                </div>
                <div className="text-[11px] text-[#8E8E98]">
                  {avgStartSkill}% Day 1 → <strong className="text-[#F5F5F7]">{avgNowSkill}%</strong> today
                </div>
              </div>
            </div>
            <span
              className="shrink-0 text-[10px] font-bold px-2.5 py-1 rounded-full text-white"
              style={{ background: 'linear-gradient(90deg, #D97757 0%, #EC4899 100%)' }}
            >
              +{skillGain}%
            </span>
          </div>

          <div className="space-y-2">
            <div className={`relative h-2.5 rounded-full overflow-hidden shadow-inner ${darkMode ? 'bg-black/35' : 'bg-white/90'}`}>
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${Math.min(100, avgNowSkill)}%`,
                  background: 'linear-gradient(90deg, #F59E0B 0%, #D97757 52%, #EC4899 100%)',
                }}
              />
              <span
                className={`absolute top-0 bottom-0 w-0.5 ${darkMode ? 'bg-white/70' : 'bg-[#1B1A1D]/55'}`}
                style={{ left: `${Math.min(100, avgStartSkill)}%` }}
              />
            </div>

            {mySkills.length > 0 && (
              <div className="grid grid-cols-5 gap-1.5">
                {mySkills.slice(0, 5).map((sk) => (
                  <div key={sk.id} className="space-y-0.5">
                    <div className={`h-1.5 rounded-full overflow-hidden ${darkMode ? 'bg-black/35' : 'bg-white/90'}`}>
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(100, sk.currentPct)}%`,
                          background: 'linear-gradient(90deg, #F59E0B, #EC4899)',
                        }}
                      />
                    </div>
                    <div className="text-[8.5px] font-semibold text-[#8E8E98] truncate text-center">
                      {sk.skillName.split(/\s+/)[0]}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </button>

        {/* 3. End-of-Day Daily Feedback (Mon–Sat ONLY, Sundays removed!) */}
        <button
          type="button"
          onClick={onOpenFeedback}
          className="tap w-full p-4 rounded-[24px] text-left space-y-3 relative overflow-hidden border border-[#38BDF8]/25"
          style={{
            background: darkMode
              ? 'linear-gradient(135deg, #101B29 0%, #161426 60%, #121216 100%)'
              : hasTodayFeedback
              ? 'linear-gradient(135deg, #ECFAF4 0%, #EAF5FF 60%, #FFFFFF 100%)'
              : 'linear-gradient(135deg, #EEF6FF 0%, #FFF4EF 60%, #FFFFFF 100%)',
            boxShadow: '0 8px 24px -14px rgba(56, 189, 248, 0.25)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="w-10 h-10 rounded-[14px] flex items-center justify-center text-white shadow-sm shrink-0"
                style={{
                  background: hasTodayFeedback
                    ? 'linear-gradient(135deg, #10B981 0%, #38BDF8 100%)'
                    : 'linear-gradient(135deg, #38BDF8 0%, #8B5CF6 100%)',
                }}
              >
                <MessageSquareText className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <div className="text-[14px] font-bold tracking-[-0.02em] text-[#F5F5F7]">
                  End-of-Day Daily Feedback
                </div>
                <div className="text-[11px] text-[#8E8E98]">
                  {fbWeekDone}/6 days (Mon–Sat) • {hasTodayFeedback ? 'Done today' : 'Pending today'}
                </div>
              </div>
            </div>
            <span
              className="shrink-0 text-[10px] font-bold px-2.5 py-1 rounded-full text-white"
              style={{
                background: hasTodayFeedback
                  ? 'linear-gradient(90deg, #10B981 0%, #38BDF8 100%)'
                  : 'linear-gradient(90deg, #D97757 0%, #EC4899 100%)',
              }}
            >
              {hasTodayFeedback ? 'DONE' : 'FILL'}
            </span>
          </div>

          <div className="space-y-2">
            <div className={`h-2.5 rounded-full overflow-hidden shadow-inner ${darkMode ? 'bg-black/35' : 'bg-white/90'}`}>
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${Math.max(fbWeekDone > 0 ? 8 : 0, fbPct)}%`,
                  background: 'linear-gradient(90deg, #38BDF8 0%, #8B5CF6 50%, #10B981 100%)',
                }}
              />
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {weekMonSat.map((d) => {
                const done = myFb.some((f) => f.date === d.iso);
                const isToday = d.iso === today;
                return (
                  <div key={d.iso} className="flex flex-col items-center gap-0.5">
                    <span
                      className={`w-full h-1.5 rounded-full ${isToday && !done ? 'ring-1 ring-[#D97757]/70' : ''}`}
                      style={{
                        background: done
                          ? 'linear-gradient(90deg, #38BDF8, #10B981)'
                          : darkMode
                          ? 'rgba(255,255,255,0.12)'
                          : 'rgba(27,26,29,0.08)',
                      }}
                    />
                    <span className={`text-[9px] font-semibold ${done ? 'text-[#38BDF8]' : 'text-[#8E8B95]'}`}>
                      {d.dayLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </button>

        {/* 4. Voice Notebook Shortcut */}
        <button
          type="button"
          onClick={onOpenNotebook}
          className="tap w-full p-4 rounded-[24px] bg-[#0B0B0D] border border-[#1F1F26] flex items-center justify-between text-left"
        >
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-[14px] bg-[#D97757] text-white flex items-center justify-center shrink-0">
              <BookMarked className="w-5 h-5" />
            </span>
            <div>
              <div className="text-[14px] font-bold text-[#F5F5F7]">Voice Notebook</div>
              <div className="text-[11px] text-[#8E8E98]">Talk freely, then check exact grammar mistakes</div>
            </div>
          </div>
          <span className="text-xs font-bold text-[#38BDF8]">Open →</span>
        </button>

        {/* 5. Dark / Light Appearance Switch */}
        <button
          type="button"
          onClick={() => {
            haptic(10);
            onToggleDarkMode();
          }}
          className="tap w-full p-3.5 rounded-[22px] bg-[#0B0B0D] border border-[#1F1F26] flex items-center justify-between text-left"
        >
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-xl bg-[#15151C] flex items-center justify-center text-[#F5F5F7]">
              {darkMode ? <Sun className="w-4 h-4 text-[#FBBF24]" /> : <Moon className="w-4 h-4 text-[#1B1A1D]" />}
            </span>
            <div>
              <div className="text-xs font-bold text-[#F5F5F7]">Appearance</div>
              <div className="text-[10.5px] text-[#8E8E98]">
                {darkMode ? 'AMOLED Dark Mode' : 'Clean White Mode'}
              </div>
            </div>
          </div>
          <span className="text-[10.5px] font-bold px-2.5 py-1 rounded-full bg-[#15151C] text-[#F5F5F7]">
            {darkMode ? 'Light' : 'Dark'}
          </span>
        </button>
      </div>

      {/* Offline Study Locker */}
      <div className="p-4 rounded-3xl bg-[#0B0B0D] border border-[#1F1F26] space-y-2.5">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[#38BDF8]" />
          <h3 className="text-sm font-bold">Offline Study Locker</h3>
        </div>
        <div className="space-y-2">
          {streamResources.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setActiveResource(r)}
              className="tap w-full p-3 rounded-2xl bg-[#121216] border border-[#1F1F26] flex items-center justify-between text-left"
            >
              <div className="min-w-0 pr-2">
                <div className="text-xs font-bold text-[#F5F5F7] truncate">{r.title}</div>
                <div className="text-[10.5px] text-[#8E8E98]">
                  {r.category} • {r.sizeLabel}
                </div>
              </div>
              <span className="text-[11px] font-semibold text-[#38BDF8] shrink-0">Read</span>
            </button>
          ))}
        </div>
      </div>

      {/* Logout */}
      <button
        type="button"
        onClick={() => {
          haptic(12);
          onLogout();
        }}
        className="tap w-full h-11 rounded-2xl bg-[#1A1014] border border-[#442029] text-xs font-semibold flex items-center justify-center gap-1.5 text-[#FDA4AF]"
      >
        <LogOut className="w-4 h-4" />
        Logout
      </button>

      {activeResource && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-end sm:items-center justify-center p-3 nls-fade-in">
          <div className="w-full max-w-[440px] max-h-[82vh] overflow-y-auto bg-[#0B0B0D] border border-[#1F1F26] rounded-3xl p-4 space-y-3 nls-slide-up">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[10.5px] font-bold uppercase text-[#38BDF8]">
                  {activeResource.category} • Offline Ready
                </div>
                <h3 className="text-base font-bold mt-0.5">{activeResource.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveResource(null)}
                className="tap w-9 h-9 rounded-full bg-[#16161E] flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 rounded-2xl bg-[#121216] border border-[#1F1F26] text-[13.5px] text-[#E4E4E9] whitespace-pre-wrap leading-relaxed">
              {activeResource.content}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
