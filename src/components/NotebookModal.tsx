import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Mic,
  MicOff,
  Sparkles,
  Plus,
  Volume2,
  Square,
  BookMarked,
  CheckCircle2,
  AlertCircle,
  Cloud,
} from 'lucide-react';
import { analyzeNotebookNote } from '../lib/aiScanner';
import { computeNoteAccuracy, countWords } from '../lib/notebookSkills';
import { DictationSession, openMicrophoneSettings, startSpeechDictation } from '../lib/speech';
import { speakText, stopSpeaking } from '../lib/tts';
import { formatShortDate, haptic, uid } from '../lib/utils';
import { NotebookAnalysis, NotebookNote } from '../types';

export function NotebookModal({
  open,
  studentId,
  notes,
  darkMode,
  geminiApiKey,
  onSaveNote,
  onClose,
}: {
  open: boolean;
  studentId: string;
  notes: NotebookNote[];
  darkMode: boolean;
  geminiApiKey?: string;
  onSaveNote: (note: NotebookNote) => void;
  onClose: () => void;
}) {
  const myNotes = notes
    .filter((n) => n.studentId === studentId)
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));

  const [activeId, setActiveId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [rawText, setRawText] = useState('');
  const [analysis, setAnalysis] = useState<NotebookAnalysis | undefined>(undefined);
  const [listening, setListening] = useState(false);
  const [livePartial, setLivePartial] = useState('');
  const [checking, setChecking] = useState(false);
  const [speakingLang, setSpeakingLang] = useState<'en' | 'mr' | null>(null);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'skill_updated'>('idle');
  const [statusMsg, setStatusMsg] = useState('');

  const recRef = useRef<DictationSession | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const pendingRef = useRef<NotebookNote | null>(null);
  const wasOpenRef = useRef(false);

  const flushPending = () => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (pendingRef.current) {
      const toSave = pendingRef.current;
      pendingRef.current = null;
      onSaveNote(toSave);
      setSaveState('saved');
    }
  };

  useEffect(() => {
    if (!open) {
      if (wasOpenRef.current) {
        flushPending();
      }
      wasOpenRef.current = false;
      recRef.current?.stop();
      recRef.current = null;
      setListening(false);
      setLivePartial('');
      stopSpeaking();
      setSpeakingLang(null);
      return;
    }
    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      const latest = myNotes[0];
      if (latest) {
        setActiveId(latest.id);
        setTitle(latest.title);
        setRawText(latest.rawText);
        setAnalysis(latest.analysis);
        setSaveState('saved');
      } else {
        setActiveId(null);
        setTitle('');
        setRawText('');
        setAnalysis(undefined);
        setSaveState('idle');
      }
      setStatusMsg('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, studentId]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, []);

  if (!open) return null;

  const buildNote = (
    idOverride: string | null,
    nextTitle: string,
    nextRaw: string,
    nextAnalysis?: NotebookAnalysis
  ): NotebookNote => {
    const nowIso = new Date().toISOString();
    const id = idOverride || activeId || uid('nb');
    return {
      id,
      studentId,
      title: nextTitle.trim() || `Note • ${formatShortDate(nowIso)}`,
      rawText: nextRaw,
      wordCount: countWords(nextRaw),
      updatedAt: nowIso,
      analysis: nextAnalysis,
    };
  };

  const scheduleAutoSave = (note: NotebookNote) => {
    setActiveId(note.id);
    pendingRef.current = note;
    setSaveState('saving');
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      if (pendingRef.current) {
        const toSave = pendingRef.current;
        pendingRef.current = null;
        onSaveNote(toSave);
        setSaveState('saved');
      }
    }, 850);
  };

  const saveImmediately = (note: NotebookNote, markSkillUpdated = false) => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    pendingRef.current = null;
    setActiveId(note.id);
    onSaveNote(note);
    setSaveState(markSkillUpdated ? 'skill_updated' : 'saved');
  };

  const newPage = () => {
    flushPending();
    stopSpeaking();
    recRef.current?.stop?.();
    setListening(false);
    setActiveId(null);
    setTitle('');
    setRawText('');
    setAnalysis(undefined);
    setSaveState('idle');
    setStatusMsg('');
    haptic(10);
  };

  const selectPage = (p: NotebookNote) => {
    flushPending();
    stopSpeaking();
    recRef.current?.stop?.();
    setListening(false);
    setActiveId(p.id);
    setTitle(p.title);
    setRawText(p.rawText);
    setAnalysis(p.analysis);
    setSaveState('saved');
    setStatusMsg('');
  };

  // Previously saved notes are kept permanently (no delete option for students)
  // Native Android + Web Voice-to-Text (NO AI runs while speaking — auto-saves text directly!)
  const toggleMic = async () => {
    setStatusMsg('');
    if (listening) {
      await recRef.current?.stop();
      recRef.current = null;
      setListening(false);
      setLivePartial('');
      return;
    }
    haptic(14);
    const session = await startSpeechDictation({
      lang: 'en-IN',
      onFinal: (spoken) => {
        if (!spoken.trim()) return;
        setRawText((prev) => {
          const next = prev ? `${prev.trim()} ${spoken.trim()}` : spoken.trim();
          const note = buildNote(activeId, title, next, analysis);
          saveImmediately(note);
          return next;
        });
      },
      onPartial: (partial) => setLivePartial(partial),
      onListeningChange: (active) => {
        setListening(active);
        if (!active) {
          recRef.current = null;
          setLivePartial('');
        }
      },
      onError: (msg) => setStatusMsg(msg),
    });
    if (session) recRef.current = session;
  };

  // Manual button ONLY: Structure paragraph + Count EXACT grammar mistakes + Marathi + Auto-Update Skill Growth!
  const handleStructureAndCheck = async () => {
    if (!rawText.trim() || checking) return;
    setChecking(true);
    setStatusMsg('');
    haptic(14);
    try {
      const res = await analyzeNotebookNote(rawText.trim(), geminiApiKey);
      const enriched: NotebookAnalysis = {
        ...res,
        accuracyPct: computeNoteAccuracy(rawText.trim(), res.mistakeCount),
        checkedAt: new Date().toISOString(),
      };
      setAnalysis(enriched);
      const note = buildNote(activeId, title, rawText, enriched);
      saveImmediately(note, true);
    } catch (e: any) {
      setStatusMsg(`Could not check grammar right now (${e?.message || 'network'}). Your note is safely saved.`);
    } finally {
      setChecking(false);
    }
  };

  const toggleSpeak = async (text: string, lang: 'en' | 'mr') => {
    if (speakingLang === lang) {
      await stopSpeaking();
      setSpeakingLang(null);
      return;
    }
    setSpeakingLang(lang);
    const res = await speakText(text, lang, () => setSpeakingLang(null));
    if (!res.ok) {
      setSpeakingLang(null);
      setStatusMsg(res.error || 'Audio unavailable');
    }
  };

  const paperStyle: React.CSSProperties = darkMode
    ? {
        backgroundImage: 'repeating-linear-gradient(to bottom, transparent 0px, transparent 31px, rgba(255,255,255,0.08) 32px)',
        backgroundColor: '#121216',
        lineHeight: '32px',
      }
    : {
        backgroundImage: 'repeating-linear-gradient(to bottom, transparent 0px, transparent 31px, rgba(56,120,210,0.16) 32px)',
        backgroundColor: '#FFFEF9',
        lineHeight: '32px',
      };

  const words = countWords(rawText);

  return (
    <div className={`${darkMode ? 'nls-dark-shell text-[#F5F5F7]' : 'nls-light-shell'} fixed inset-0 z-[75] bg-black/50 flex items-stretch sm:items-center justify-center p-0 sm:p-2 nls-fade-in`}>
      <div className="w-full max-w-[480px] h-[100dvh] sm:h-[96vh] bg-[#0B0B0D] rounded-none sm:rounded-[28px] flex flex-col overflow-hidden shadow-2xl border-0 sm:border border-[#1F1F26] nls-slide-up">
        {/* Header (safe-top prevents status bar / clock overlap on Android) */}
        <div className="safe-top px-4 pb-3 border-b border-[#18181F] flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#D97757] text-white flex items-center justify-center shrink-0">
              <BookMarked className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-[#F5F5F7]">Voice Notebook</h3>
              <p className="text-[10.5px] text-[#8E8E98] flex items-center gap-1 truncate">
                {saveState === 'saving' ? (
                  'Saving note...'
                ) : saveState === 'skill_updated' ? (
                  <span className="text-[#34D399] font-semibold">Saved • Skill Growth updated!</span>
                ) : saveState === 'saved' ? (
                  <>
                    <Cloud className="w-3 h-3 text-[#34D399] shrink-0" />
                    <span className="text-[#34D399] font-medium">Auto-saved</span>
                    <span>• {words} word{words === 1 ? '' : 's'}</span>
                  </>
                ) : (
                  'Talk or type freely — auto-saves to your profile'
                )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={newPage}
              className="tap h-9 px-3 rounded-full bg-[#15151C] border border-[#262634] text-[11px] font-bold text-[#F5F5F7] flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> New
            </button>
            <button
              type="button"
              onClick={() => {
                flushPending();
                stopSpeaking();
                recRef.current?.stop?.();
                onClose();
              }}
              className="tap w-9 h-9 rounded-full bg-[#15151C] border border-[#262634] flex items-center justify-center text-[#F5F5F7]"
              aria-label="Close notebook"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Saved Pages Strip (Permanent History — No Delete) */}
        {myNotes.length > 0 && (
          <div className="flex gap-2 overflow-x-auto no-scrollbar px-3 py-2 border-b border-[#18181F]">
            {myNotes.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => selectPage(p)}
                className={`shrink-0 max-w-[150px] truncate px-3.5 py-1.5 rounded-full text-[11px] font-semibold border ${
                  activeId === p.id
                    ? 'bg-[#1B1A1D] text-white border-transparent'
                    : 'bg-[#121216] text-[#8E8E98] border-[#1F1F26]'
                }`}
              >
                {p.title}
              </button>
            ))}
          </div>
        )}

        {/* Scrollable Notebook Body: TOP = Raw Note | BOTTOM = Mistakes Count + Corrected EN + Marathi */}
        <div className="safe-bottom flex-1 overflow-y-auto p-3.5 space-y-4">
          {/* TOP: Ruled Notebook Sheet */}
          <div className="rounded-2xl border border-[#1F1F26] overflow-hidden shadow-sm">
            <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[#1F1F26] bg-[#121216]">
              <input
                type="text"
                value={title}
                onChange={(e) => {
                  const val = e.target.value;
                  setTitle(val);
                  if (rawText.trim() || val.trim()) {
                    scheduleAutoSave(buildNote(activeId, val, rawText, analysis));
                  }
                }}
                placeholder="Note title (e.g. Today's Practice)"
                className="flex-1 bg-transparent text-xs font-bold text-[#F5F5F7] placeholder:text-[#8E8E98] focus:outline-none"
              />
              <button
                type="button"
                onClick={toggleMic}
                className={`tap flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-bold border ${
                  listening
                    ? 'bg-[#B4441C] border-[#B4441C] text-white'
                    : 'bg-[#15151C] border-[#262634] text-[#F5F5F7]'
                }`}
              >
                {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                {listening ? 'Stop Mic' : 'Talk'}
              </button>
            </div>

            {(listening || livePartial) && (
              <div className="px-3.5 py-1.5 border-b border-[#1F1F26] bg-[#29160D] text-[11px] text-[#FBBF24] flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#EF4444] animate-pulse shrink-0" />
                <span className="truncate">
                  {livePartial ? `Hearing: "${livePartial}"` : 'Listening... speak clearly'}
                </span>
              </div>
            )}

            <div className="relative flex">
              {/* Classic Notebook Red Margin Line */}
              <div className="w-7 shrink-0 border-r border-[#D97757]/40" style={paperStyle} />
              <textarea
                rows={15}
                spellCheck={false}
                value={rawText}
                onChange={(e) => {
                  const val = e.target.value;
                  setRawText(val);
                  scheduleAutoSave(buildNote(activeId, title, val, analysis));
                }}
                placeholder="Tap Talk above (or your keyboard mic) and speak as much as you want. Everything auto-saves cleanly without AI changing your words..."
                className="flex-1 min-h-[480px] px-3 py-1 text-[14px] text-[#F5F5F7] placeholder:text-[#8E8E98] focus:outline-none resize-none"
                style={paperStyle}
              />
            </div>
          </div>

          {/* Explicit Manual Trigger Button */}
          <button
            type="button"
            disabled={checking || !rawText.trim()}
            onClick={handleStructureAndCheck}
            className="tap w-full h-12 rounded-2xl nls-grad-bg text-white font-bold text-xs flex items-center justify-center gap-2 disabled:opacity-40"
          >
            <Sparkles className="w-4 h-4" />
            {checking ? 'Checking Grammar & Updating Skills...' : 'Structure & Show Grammar Mistakes'}
          </button>

          {statusMsg && (
            <div className="flex items-start justify-between gap-2 p-3 rounded-xl bg-[#261B08] border border-[#F59E0B]/40 text-xs text-[#FBBF24]">
              <div className="flex items-start gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{statusMsg}</span>
              </div>
              {statusMsg.toLowerCase().includes('permission') && (
                <button
                  type="button"
                  onClick={() => openMicrophoneSettings()}
                  className="shrink-0 px-2.5 py-1 rounded-lg bg-[#F59E0B] text-black text-[10.5px] font-bold"
                >
                  Open Settings
                </button>
              )}
            </div>
          )}

          {/* BOTTOM: Exact Mistake Count + Corrections + Structured English + Marathi */}
          {analysis && (
            <div className="space-y-3 pt-1 pb-4">
              {/* Exact Mistake Counter Banner */}
              <div
                className={`p-3.5 rounded-2xl border flex items-center justify-between ${
                  analysis.mistakeCount === 0
                    ? 'bg-[#08241A] border-[#10B981]/40'
                    : 'bg-[#260D14] border-[#EF4444]/35'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {analysis.mistakeCount === 0 ? (
                    <CheckCircle2 className="w-5 h-5 text-[#34D399]" />
                  ) : (
                    <AlertCircle className="w-5 h-5 text-[#FB7185]" />
                  )}
                  <div>
                    <div className="text-sm font-extrabold text-[#F5F5F7]">
                      {analysis.mistakeCount === 0
                        ? '0 Grammar Mistakes — Great Job!'
                        : `${analysis.mistakeCount} Grammar Mistake${analysis.mistakeCount === 1 ? '' : 's'} Found`}
                    </div>
                    <div className="text-[11px] text-[#8E8E98]">
                      {typeof analysis.accuracyPct === 'number'
                        ? `English accuracy: ${analysis.accuracyPct}% • Added to Skill Growth Tracker`
                        : 'Review each fix below to improve daily'}
                    </div>
                  </div>
                </div>
                <span className="px-3 py-1 rounded-full bg-[#1B1A1D] text-white text-sm font-extrabold">
                  {analysis.mistakeCount}
                </span>
              </div>

              {/* Exact Mistakes List */}
              {analysis.mistakes.length > 0 && (
                <div className="space-y-2">
                  {analysis.mistakes.map((m, i) => (
                    <div key={i} className="p-3 rounded-2xl bg-[#121216] border border-[#1F1F26] text-xs space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="line-through text-[#FB7185] font-semibold">{m.wrong}</span>
                        <span className="text-[#8E8E98]">→</span>
                        <span className="text-[#34D399] font-bold">{m.right}</span>
                      </div>
                      <div className="text-[11px] text-[#8E8E98]">{m.reason}</div>
                    </div>
                  ))}
                </div>
              )}

              {/* Structured Simple English Paragraph (Course Modal Style) */}
              <div className="p-4 rounded-2xl bg-[#121216] border border-[#1F1F26] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10.5px] font-bold uppercase text-[#38BDF8]">Corrected & Structured English</span>
                  <button
                    type="button"
                    onClick={() => toggleSpeak(analysis.structuredEn, 'en')}
                    className="text-[11px] font-bold text-[#38BDF8] flex items-center gap-1"
                  >
                    {speakingLang === 'en' ? <Square className="w-3 h-3 fill-current" /> : <Volume2 className="w-3.5 h-3.5" />}
                    {speakingLang === 'en' ? 'Stop' : 'Hear'}
                  </button>
                </div>
                <p className="text-[13.5px] text-[#F5F5F7] leading-relaxed whitespace-pre-wrap">
                  {analysis.structuredEn}
                </p>
              </div>

              {/* Marathi Explanation (Course Modal Style) */}
              {analysis.marathi && (
                <div className="p-4 rounded-2xl bg-[#14111B] border border-[#8B5CF6]/30 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10.5px] font-bold uppercase text-[#F472B6]">Marathi Meaning</span>
                    <button
                      type="button"
                      onClick={() => toggleSpeak(analysis.marathi, 'mr')}
                      className="text-[11px] font-bold text-[#F472B6] flex items-center gap-1"
                    >
                      {speakingLang === 'mr' ? <Square className="w-3 h-3 fill-current" /> : <Volume2 className="w-3.5 h-3.5" />}
                      {speakingLang === 'mr' ? 'Stop' : 'Hear'}
                    </button>
                  </div>
                  <p className="text-[13.5px] text-[#F5F5F7] leading-relaxed whitespace-pre-wrap">
                    {analysis.marathi}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
