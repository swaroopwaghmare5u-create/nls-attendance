import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  CalendarClock,
  FileSpreadsheet,
  ChevronDown,
  ChevronUp,
  Volume2,
  Square,
  CheckCircle2,
  Sparkles,
  ExternalLink,
  X,
  Check,
  Clock,
  MapPin,
  User as UserIcon,
  Award,
} from 'lucide-react';
import {
  Batch,
  PaperPatternSection,
  SubModule,
  SyllabusModule,
  SyllabusProgressItem,
  TimetableSlot,
  User,
} from '../types';
import { haptic } from '../lib/utils';
import { generateExtraSimpleSummary, generateTopicQuiz, QuizQuestion } from '../lib/aiScanner';
import { speakText, stopSpeaking } from '../lib/tts';

type CourseTab = 'syllabus' | 'timetable' | 'pattern';
const DAYS: TimetableSlot['day'][] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const PART_COLORS = ['#8B5CF6', '#38BDF8', '#EC4899', '#10B981', '#F59E0B'];

export function CourseHub({
  user,
  batch,
  syllabus,
  progress,
  timetable,
  paperPattern,
  geminiApiKey,
  darkMode = false,
  initialSubTab = 'syllabus',
  onToggleProgress,
}: {
  user: User;
  batch?: Batch;
  syllabus: SyllabusModule[];
  progress: SyllabusProgressItem[];
  timetable: TimetableSlot[];
  paperPattern: PaperPatternSection[];
  geminiApiKey?: string;
  darkMode?: boolean;
  initialSubTab?: CourseTab;
  onToggleProgress: (subModuleId: string, field: 'completed' | 'understood') => void;
}) {
  const [subTab, setSubTab] = useState<CourseTab>(initialSubTab);
  const [openModuleId, setOpenModuleId] = useState<string | null>(null);
  const [selectedSub, setSelectedSub] = useState<{ mod: SyllabusModule; sub: SubModule } | null>(null);
  const [selectedDay, setSelectedDay] = useState<TimetableSlot['day']>(() => {
    const idx = new Date().getDay(); // 0=Sun
    return DAYS[idx === 0 ? 0 : Math.min(5, idx - 1)];
  });

  // Topic summary TTS + optional AI extra example
  const [speakingLang, setSpeakingLang] = useState<'en' | 'mr' | null>(null);
  const [summaryMode, setSummaryMode] = useState<'both' | 'en' | 'mr'>('both');
  const [aiExtra, setAiExtra] = useState<Record<string, { en: string; mr: string }>>({});
  const [aiLoading, setAiLoading] = useState(false);
  const [quizMap, setQuizMap] = useState<Record<string, QuizQuestion[]>>({});
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizLoading, setQuizLoading] = useState(false);
  const [ttsMsg, setTtsMsg] = useState('');

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  const stopSpeech = () => {
    stopSpeaking();
    setSpeakingLang(null);
  };

  const speakSummary = async (sub: SubModule, lang: 'en' | 'mr') => {
    setTtsMsg('');
    if (speakingLang === lang) {
      stopSpeech();
      return;
    }
    stopSpeech();
    const extra = aiExtra[sub.id];
    const text = lang === 'mr' ? (extra?.mr || sub.summaryMr) : (extra?.en || sub.summaryEn);
    setSpeakingLang(lang);
    haptic(10);
    const res = await speakText(text, lang, () => setSpeakingLang(null));
    if (!res.ok) {
      setSpeakingLang(null);
      setTtsMsg(res.error || 'Could not start audio playback.');
    }
  };

  const stream = batch?.stream === 'Logistics' ? 'Logistics' : 'ITES';
  const streamModules = useMemo(
    () => syllabus.filter((m) => m.stream === stream).sort((a, b) => a.number - b.number),
    [syllabus, stream]
  );

  useEffect(() => {
    if (!openModuleId && streamModules.length > 0) {
      setOpenModuleId(streamModules[0].id);
    }
  }, [streamModules, openModuleId]);

  const progressMap = useMemo(() => {
    const m = new Map<string, SyllabusProgressItem>();
    for (const item of progress) {
      if (item.studentId === user.id) m.set(item.subModuleId, item);
    }
    return m;
  }, [progress, user.id]);

  const totalSubs = streamModules.reduce((acc, m) => acc + m.subModules.length, 0);
  const completedSubs = streamModules.reduce(
    (acc, m) => acc + m.subModules.filter((s) => progressMap.get(s.id)?.completed).length,
    0
  );
  const understoodSubs = streamModules.reduce(
    (acc, m) => acc + m.subModules.filter((s) => progressMap.get(s.id)?.understood).length,
    0
  );
  const totalHours = streamModules.reduce((acc, m) => acc + m.hours, 0);
  const overallPct = totalSubs ? Math.round((completedSubs / totalSubs) * 100) : 0;

  // Timetable for batch (fallback to stream's first batch if custom batch has no slots yet)
  const daySlots = useMemo(() => {
    const direct = timetable.filter((t) => t.batchId === user.batchId && t.day === selectedDay);
    if (direct.length > 0) return direct;
    const fallbackBatchId = stream === 'Logistics' ? 'b_log_1' : 'b_ites_1';
    return timetable.filter((t) => t.batchId === fallbackBatchId && t.day === selectedDay);
  }, [timetable, user.batchId, selectedDay, stream]);

  const streamPattern = useMemo(
    () => paperPattern.filter((p) => p.stream === stream),
    [paperPattern, stream]
  );
  const totalMarks = streamPattern.reduce((acc, p) => acc + p.marks, 0) || 100;

  const handleAskAi = async (sub: SubModule) => {
    setAiLoading(true);
    setTtsMsg('');
    try {
      const res = await generateExtraSimpleSummary(sub.title, geminiApiKey || '');
      if (res.en || res.mr) {
        setAiExtra((prev) => ({ ...prev, [sub.id]: res }));
      }
    } catch (e: any) {
      setTtsMsg(`Could not reach AI right now (${e?.message || 'offline'}). Showing offline summary below.`);
    } finally {
      setAiLoading(false);
    }
  };

  const handleLoadQuiz = async (sub: SubModule) => {
    setQuizLoading(true);
    setTtsMsg('');
    try {
      const qs = await generateTopicQuiz(sub.title, geminiApiKey || '');
      if (qs.length > 0) {
        setQuizMap((prev) => ({ ...prev, [sub.id]: qs }));
      } else {
        setTtsMsg('Quiz could not load — try again.');
      }
    } catch (e: any) {
      setTtsMsg(`Quiz unavailable offline (${e?.message || 'network'}).`);
    } finally {
      setQuizLoading(false);
    }
  };

  return (
    <div className="px-4 pt-2 pb-28 space-y-4 nls-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-extrabold text-[#F5F5F7]">Course & Study Plan</h2>
          <p className="text-xs text-[#8E8E98]">
            {stream === 'ITES' ? 'ITeS / BPO • 10 Modules • 200 Hours' : `${batch?.name || 'Logistics'} Curriculum`}
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-[#16161F] border border-[#262634] text-[10.5px] font-bold text-[#38BDF8]">
          {overallPct}% Done
        </span>
      </div>

      {/* Segmented Control */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[#0B0B0D] border border-[#1F1F26]">
        {[
          { id: 'syllabus', label: 'Syllabus', icon: BookOpen },
          { id: 'timetable', label: 'Timetable', icon: CalendarClock },
          { id: 'pattern', label: 'Paper Pattern', icon: FileSpreadsheet },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                haptic(8);
                setSubTab(t.id as CourseTab);
              }}
              className={`tap flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-[11.5px] font-bold ${
                active ? 'nls-grad-bg text-white' : 'text-[#8E8E98]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* ---- TAB 1: SYLLABUS ---- */}
      {subTab === 'syllabus' && (
        <div className="space-y-3.5">
          {/* Course Progress Hero Card */}
          <div className="p-4 rounded-3xl bg-[#0B0B0D] border border-[#1F1F26] space-y-3">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div>
                <div className="text-xl font-extrabold text-[#F5F5F7]">{streamModules.length}</div>
                <div className="text-[10px] text-[#8E8E98]">Modules</div>
              </div>
              <div>
                <div className="text-xl font-extrabold text-[#38BDF8]">{totalHours}h</div>
                <div className="text-[10px] text-[#8E8E98]">Total Hours</div>
              </div>
              <div>
                <div className="text-xl font-extrabold text-[#34D399]">
                  {completedSubs}/{totalSubs}
                </div>
                <div className="text-[10px] text-[#8E8E98]">Completed</div>
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="h-2.5 rounded-full bg-[#16161F] overflow-hidden">
                <div className="h-full rounded-full nls-grad-bg transition-all duration-300" style={{ width: `${overallPct}%` }} />
              </div>
              <div className="flex justify-between text-[10.5px] text-[#8E8E98]">
                <span>Completed: {completedSubs} topics</span>
                <span className="text-[#34D399] font-semibold">Understood: {understoodSubs} topics</span>
              </div>
            </div>
          </div>

          <div className="text-[11px] text-[#8E8E98] px-1">
            Tap any sub-module to read its <strong className="text-[#F5F5F7]">Simple English + Marathi</strong> summary, listen aloud, or tick your progress.
          </div>

          {/* Expandable Module Cards */}
          <div className="space-y-2.5">
            {streamModules.map((mod) => {
              const isOpen = openModuleId === mod.id;
              const modDone = mod.subModules.filter((s) => progressMap.get(s.id)?.completed).length;
              const modUnderstood = mod.subModules.filter((s) => progressMap.get(s.id)?.understood).length;
              const modPct = mod.subModules.length ? Math.round((modDone / mod.subModules.length) * 100) : 0;

              return (
                <div
                  key={mod.id}
                  className="rounded-3xl bg-[#0B0B0D] border border-[#1F1F26] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => {
                      haptic(8);
                      setOpenModuleId(isOpen ? null : mod.id);
                    }}
                    className="w-full p-4 flex items-center gap-3 text-left"
                  >
                    <div className="w-11 h-11 rounded-2xl nls-grad-bg flex flex-col items-center justify-center shrink-0 text-white leading-none">
                      <span className="text-[9px] font-semibold opacity-90">MOD</span>
                      <span className="text-base font-extrabold">{mod.number}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13.5px] font-bold text-[#F5F5F7] leading-snug">{mod.title}</div>
                      <div className="flex items-center gap-2 text-[10.5px] text-[#8E8E98] mt-1">
                        <span className="text-[#38BDF8] font-semibold">{mod.hours} hrs</span>
                        <span>•</span>
                        <span>
                          {modDone}/{mod.subModules.length} done
                        </span>
                        {modUnderstood > 0 && (
                          <>
                            <span>•</span>
                            <span className="text-[#34D399]">{modUnderstood} clear</span>
                          </>
                        )}
                      </div>
                      <div className="h-1.5 rounded-full bg-[#171720] mt-2 overflow-hidden">
                        <div className="h-full rounded-full bg-[#34D399]" style={{ width: `${modPct}%` }} />
                      </div>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-[#8E8E98] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#8E8E98] shrink-0" />
                    )}
                  </button>

                  {isOpen && (
                    <div className="px-3 pb-3 pt-1 border-t border-[#18181F] space-y-2">
                      {mod.subModules.map((sub) => {
                        const pr = progressMap.get(sub.id);
                        const done = Boolean(pr?.completed);
                        const clear = Boolean(pr?.understood);
                        return (
                          <div
                            key={sub.id}
                            className={`rounded-2xl p-3 border ${
                              clear
                                ? 'bg-[#071D15] border-[#10B981]/35'
                                : done
                                ? 'bg-[#121622] border-[#38BDF8]/30'
                                : 'bg-[#121216] border-[#1F1F26]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                haptic(10);
                                setTtsMsg('');
                                stopSpeech();
                                setSelectedSub({ mod, sub });
                              }}
                              className="w-full text-left flex items-start gap-2.5"
                            >
                              <span className="shrink-0 mt-0.5 px-2 py-0.5 rounded-lg bg-[#1D1D28] text-[10.5px] font-bold text-[#A78BFA]">
                                {sub.id}
                              </span>
                              <span className="text-[12.5px] font-medium text-[#F5F5F7] leading-snug flex-1">
                                {sub.title}
                              </span>
                              <Volume2 className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" />
                            </button>

                            <div className="flex items-center gap-2 mt-2.5 pt-2 border-t border-white/5">
                              <button
                                type="button"
                                onClick={() => {
                                  haptic(10);
                                  onToggleProgress(sub.id, 'completed');
                                }}
                                className={`tap flex-1 py-1.5 px-2 rounded-xl text-[10.5px] font-bold flex items-center justify-center gap-1 border ${
                                  done
                                    ? 'bg-[#112A3D] border-[#38BDF8]/60 text-[#38BDF8]'
                                    : 'bg-[#0B0B0D] border-[#262632] text-[#8E8E98]'
                                }`}
                              >
                                <Check className="w-3 h-3" />
                                Completed
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  haptic(10);
                                  onToggleProgress(sub.id, 'understood');
                                }}
                                className={`tap flex-1 py-1.5 px-2 rounded-xl text-[10.5px] font-bold flex items-center justify-center gap-1 border ${
                                  clear
                                    ? 'bg-[#083020] border-[#10B981]/60 text-[#34D399]'
                                    : 'bg-[#0B0B0D] border-[#262632] text-[#8E8E98]'
                                }`}
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                Understood
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ---- TAB 2: TIMETABLE ---- */}
      {subTab === 'timetable' && (
        <div className="space-y-3">
          <div className="grid grid-cols-6 gap-1.5">
            {DAYS.map((day) => (
              <button
                key={day}
                type="button"
                onClick={() => {
                  haptic(8);
                  setSelectedDay(day);
                }}
                className={`tap py-2.5 rounded-2xl text-xs font-bold border ${
                  selectedDay === day
                    ? 'nls-grad-bg text-white border-transparent'
                    : 'bg-[#0B0B0D] border-[#1F1F26] text-[#8E8E98]'
                }`}
              >
                {day}
              </button>
            ))}
          </div>

          {daySlots.length === 0 ? (
            <div className="p-8 rounded-3xl bg-[#0B0B0D] border border-[#1F1F26] text-center space-y-1.5">
              <CalendarClock className="w-8 h-8 text-[#8E8E98] mx-auto" />
              <div className="text-sm font-bold">No classes scheduled for {selectedDay}</div>
              <p className="text-xs text-[#8E8E98]">Self-study, revision & Duolingo practice day!</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {daySlots.map((slot, i) => (
                <div
                  key={slot.id}
                  className="p-4 rounded-3xl bg-[#0B0B0D] border border-[#1F1F26] flex items-start gap-3"
                >
                  <div
                    className="w-1.5 self-stretch rounded-full shrink-0"
                    style={{ background: PART_COLORS[i % PART_COLORS.length] }}
                  />
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#38BDF8] flex items-center gap-1">
                        <Clock className="w-3 h-3" /> {slot.timeRange}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#191926] text-[10px] font-bold text-[#A78BFA]">
                        {slot.moduleTag}
                      </span>
                    </div>
                    <div className="text-[15px] font-bold text-[#F5F5F7]">{slot.subject}</div>
                    <div className="flex items-center gap-3 text-[11px] text-[#8E8E98]">
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3 h-3" /> {slot.room}
                      </span>
                      <span className="flex items-center gap-1">
                        <UserIcon className="w-3 h-3" /> {slot.trainer}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ---- TAB 3: PAPER PATTERN ---- */}
      {subTab === 'pattern' && (
        <div className="space-y-3.5">
          {/* Total Marks Stacked Bar */}
          <div className="p-4 rounded-3xl bg-[#0B0B0D] border border-[#1F1F26] space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#8E8E98] font-semibold">
                  Final Exam Blueprint
                </div>
                <div className="text-2xl font-extrabold mt-0.5">{totalMarks} Total Marks</div>
              </div>
              <div className="w-11 h-11 rounded-2xl nls-grad-bg flex items-center justify-center">
                <Award className="w-6 h-6 text-white" />
              </div>
            </div>

            <div className="h-3.5 rounded-full overflow-hidden flex gap-0.5 bg-[#16161F]">
              {streamPattern.map((p, i) => (
                <div
                  key={p.id}
                  style={{
                    width: `${(p.marks / totalMarks) * 100}%`,
                    background: PART_COLORS[i % PART_COLORS.length],
                  }}
                  title={`${p.part}: ${p.marks} marks`}
                />
              ))}
            </div>
            <div className="text-[11px] text-[#34D399] font-semibold">
              Passing criteria: 40% in Theory + 50% in Practical/Viva
            </div>
          </div>

          <div className="space-y-2.5">
            {streamPattern.map((p, i) => (
              <div
                key={p.id}
                className="p-4 rounded-3xl bg-[#0B0B0D] border border-[#1F1F26] space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ background: PART_COLORS[i % PART_COLORS.length] }}
                    />
                    <span className="text-sm font-bold text-[#F5F5F7]">{p.part}</span>
                  </div>
                  <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-[#191926] text-xs font-extrabold text-[#F5F5F7]">
                    {p.marks} M
                  </span>
                </div>
                <div className="text-xs text-[#38BDF8] font-medium">
                  Duration: {p.duration} • {p.questionType}
                </div>
                <div className="text-xs text-[#A1A1AA] leading-relaxed">
                  Covers: {p.topics}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ---- SUB-MODULE SUMMARY + AUDIO MODAL (Portaled above bottom dock) ---- */}
      {selectedSub && typeof document !== 'undefined' && createPortal((() => {
        const { mod, sub } = selectedSub;
        const pr = progressMap.get(sub.id);
        const done = Boolean(pr?.completed);
        const clear = Boolean(pr?.understood);
        const extra = aiExtra[sub.id];
        const googleUrl = `https://www.google.com/search?q=${encodeURIComponent(
          sub.googleQuery || `${sub.title} simple explanation for beginners`
        )}`;

        return (
          <div className={`${darkMode ? 'nls-dark-shell text-[#F5F5F7]' : 'nls-light-shell'} fixed inset-0 z-[70] bg-black/45 flex items-end sm:items-center justify-center p-2 nls-fade-in`}>
            <div className="w-full max-w-[460px] max-h-[92vh] overflow-y-auto bg-[#0B0B0D] border border-[#1F1F26] rounded-3xl p-4 space-y-3.5 nls-slide-up">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#A78BFA]">
                    Module {mod.number} • Topic {sub.id} ({mod.hours}h Module)
                  </div>
                  <h3 className="text-[15px] font-extrabold text-[#F5F5F7] mt-0.5 leading-snug">
                    {sub.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    stopSpeech();
                    setSelectedSub(null);
                  }}
                  className="tap w-9 h-9 rounded-full bg-[#16161E] border border-[#262634] text-[#F5F5F7] flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* View Language Toggle (Summary Only) */}
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#121216] border border-[#1F1F26]">
                {[
                  { id: 'both', label: 'EN + Marathi' },
                  { id: 'en', label: 'Simple English' },
                  { id: 'mr', label: 'Marathi' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSummaryMode(opt.id as any)}
                    className={`py-1.5 rounded-lg text-[11px] font-bold ${
                      summaryMode === opt.id ? 'bg-[#1B1A1D] text-white' : 'text-[#6D6B72]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Audio Player Buttons */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => speakSummary(sub, 'en')}
                  className={`tap h-10 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border ${
                    speakingLang === 'en'
                      ? 'bg-[#122638] border-[#38BDF8] text-[#38BDF8]'
                      : 'bg-[#121216] border-[#262634] text-[#F5F5F7]'
                  }`}
                >
                  {speakingLang === 'en' ? <Square className="w-3.5 h-3.5 fill-current" /> : <Volume2 className="w-4 h-4 text-[#38BDF8]" />}
                  {speakingLang === 'en' ? 'Stop Audio' : 'Hear in English'}
                </button>
                <button
                  type="button"
                  onClick={() => speakSummary(sub, 'mr')}
                  className={`tap h-10 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border ${
                    speakingLang === 'mr'
                      ? 'bg-[#2A1633] border-[#EC4899] text-[#F472B6]'
                      : 'bg-[#121216] border-[#262634] text-[#F5F5F7]'
                  }`}
                >
                  {speakingLang === 'mr' ? <Square className="w-3.5 h-3.5 fill-current" /> : <Volume2 className="w-4 h-4 text-[#EC4899]" />}
                  {speakingLang === 'mr' ? 'Stop Audio' : 'Hear in Marathi'}
                </button>
              </div>

              {ttsMsg && (
                <div className="text-[11px] text-[#FBBF24] bg-[#261B08] border border-[#F59E0B]/40 rounded-xl px-3 py-2">
                  {ttsMsg}
                </div>
              )}

              {/* Simple English Summary Card */}
              {(summaryMode === 'both' || summaryMode === 'en') && (
                <div className="p-3.5 rounded-2xl bg-[#121216] border border-[#1F1F26] space-y-1.5">
                  <div className="text-[10.5px] font-bold uppercase text-[#38BDF8]">Simple English Summary</div>
                  <p className="text-[13.5px] text-[#F5F5F7] leading-relaxed">
                    {extra?.en || sub.summaryEn}
                  </p>
                  {sub.example && (
                    <div className="text-xs text-[#A78BFA] pt-1">
                      <strong>Example:</strong> {sub.example}
                    </div>
                  )}
                </div>
              )}

              {/* Marathi Summary Card */}
              {(summaryMode === 'both' || summaryMode === 'mr') && (
                <div className="p-3.5 rounded-2xl bg-[#14111B] border border-[#8B5CF6]/30 space-y-1.5">
                  <div className="text-[10.5px] font-bold uppercase text-[#F472B6]">Marathi Explanation (Simple)</div>
                  <p className="text-[14px] text-[#F5F5F7] leading-relaxed">
                    {extra?.mr || sub.summaryMr}
                  </p>
                </div>
              )}

              {/* Google Search + AI Extra Example + AI Quiz */}
              <div className="grid grid-cols-3 gap-1.5">
                <a
                  href={googleUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="tap h-10 rounded-xl bg-[#121B28] border border-[#38BDF8]/40 text-[#38BDF8] text-[11px] font-bold flex items-center justify-center gap-1"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Google
                </a>
                <button
                  type="button"
                  onClick={() => handleAskAi(sub)}
                  disabled={aiLoading}
                  className="tap h-10 rounded-xl bg-[#1E142D] border border-[#8B5CF6]/40 text-[#C4B5FD] text-[11px] font-bold flex items-center justify-center gap-1 disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {aiLoading ? 'Wait...' : 'AI Example'}
                </button>
                <button
                  type="button"
                  onClick={() => handleLoadQuiz(sub)}
                  disabled={quizLoading}
                  className="tap h-10 rounded-xl bg-[#0D221B] border border-[#10B981]/40 text-[#6EE7B7] text-[11px] font-bold flex items-center justify-center gap-1 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {quizLoading ? 'Wait...' : 'AI Quiz'}
                </button>
              </div>

              {/* AI 3-Question Mini Quiz */}
              {quizMap[sub.id] && quizMap[sub.id].length > 0 && (
                <div className="p-3.5 rounded-2xl bg-[#0E1418] border border-[#10B981]/35 space-y-3">
                  <div className="text-[11px] font-bold uppercase text-[#34D399]">Quick AI Quiz (3 Questions)</div>
                  {quizMap[sub.id].map((q, qi) => {
                    const ansKey = `${sub.id}_${qi}`;
                    const picked = quizAnswers[ansKey];
                    const answered = picked !== undefined;
                    return (
                      <div key={qi} className="space-y-1.5 text-xs">
                        <div className="font-semibold text-[#F5F5F7]">
                          {qi + 1}. {q.question}
                        </div>
                        <div className="grid grid-cols-1 gap-1.5">
                          {q.options.map((opt, oi) => {
                            const isRight = oi === q.correctIndex;
                            let cls = 'bg-[#121216] border-[#1F1F26] text-[#D4D4D8]';
                            if (answered && oi === picked) {
                              cls = isRight
                                ? 'bg-[#083020] border-[#10B981] text-[#6EE7B7] font-bold'
                                : 'bg-[#331018] border-[#EF4444] text-[#FDA4AF]';
                            } else if (answered && isRight) {
                              cls = 'bg-[#083020]/60 border-[#10B981]/60 text-[#6EE7B7]';
                            }
                            return (
                              <button
                                key={oi}
                                type="button"
                                onClick={() => setQuizAnswers((p) => ({ ...p, [ansKey]: oi }))}
                                className={`tap text-left px-3 py-2 rounded-xl border text-[11.5px] ${cls}`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                        {answered && q.explanation && (
                          <div className="text-[10.5px] text-[#38BDF8]">{q.explanation}</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Progress Tick Checkboxes */}
              <div className="pt-2 border-t border-[#18181F] grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    haptic(14);
                    onToggleProgress(sub.id, 'completed');
                  }}
                  className={`tap h-12 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-1.5 border ${
                    done
                      ? 'bg-[#112A3D] border-[#38BDF8] text-[#38BDF8]'
                      : 'bg-[#121216] border-[#262634] text-[#F5F5F7]'
                  }`}
                >
                  <Check className="w-4 h-4" />
                  {done ? 'Completed ✓' : 'Mark Completed'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    haptic(16);
                    onToggleProgress(sub.id, 'understood');
                  }}
                  className={`tap h-12 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-1.5 border ${
                    clear
                      ? 'bg-[#083020] border-[#10B981] text-[#34D399]'
                      : 'nls-grad-bg border-transparent text-white'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {clear ? 'Fully Understood ✓' : 'Fully Understood'}
                </button>
              </div>
            </div>
          </div>
        );
      })(), document.body)}
    </div>
  );
}
