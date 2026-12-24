import React, { useEffect, useState } from 'react';
import { X, Sparkles, Send, Volume2, Square } from 'lucide-react';
import { askAiStudyBuddy } from '../lib/aiScanner';
import { speakText, stopSpeaking } from '../lib/tts';
import { haptic } from '../lib/utils';

const QUICK_PROMPTS = [
  'Explain VLOOKUP in Excel simply',
  'Write a polite customer call greeting',
  'Help me introduce myself in an interview',
  'Explain FIFO rule in Marathi',
  'What is phishing & OTP scam?',
];

interface BuddyTurn {
  q: string;
  en: string;
  mr: string;
}

export function AiBuddyModal({
  open,
  geminiApiKey,
  onClose,
}: {
  open: boolean;
  geminiApiKey?: string;
  onClose: () => void;
}) {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [turns, setTurns] = useState<BuddyTurn[]>([]);
  const [err, setErr] = useState('');
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      stopSpeaking();
      setSpeakingKey(null);
    }
  }, [open]);

  if (!open) return null;

  const ask = async (rawQ: string) => {
    const q = rawQ.trim();
    if (!q || loading) return;
    setErr('');
    setInput('');
    setLoading(true);
    haptic(12);
    try {
      const res = await askAiStudyBuddy(q, geminiApiKey);
      setTurns((prev) => [{ q, en: res.en, mr: res.mr }, ...prev]);
    } catch (e: any) {
      setErr(`AI busy right now (${e?.message || 'network'}). Please try again in a second.`);
    } finally {
      setLoading(false);
    }
  };

  const toggleSpeak = async (key: string, text: string, lang: 'en' | 'mr') => {
    if (speakingKey === key) {
      await stopSpeaking();
      setSpeakingKey(null);
      return;
    }
    setSpeakingKey(key);
    const res = await speakText(text, lang, () => setSpeakingKey(null));
    if (!res.ok) {
      setSpeakingKey(null);
      setErr(res.error || 'Audio unavailable');
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/92 flex items-end sm:items-center justify-center p-2 nls-fade-in">
      <div className="w-full max-w-[460px] h-[88vh] bg-[#0B0B0D] border border-[#1F1F26] rounded-3xl flex flex-col overflow-hidden nls-slide-up">
        <div className="flex items-center justify-between p-4 border-b border-[#18181F]">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl nls-grad-bg flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-white" />
            </span>
            <div>
              <h3 className="text-sm font-extrabold">NLS AI Study Buddy</h3>
              <p className="text-[10.5px] text-[#8E8E98]">Ask any doubt in Simple English + Marathi</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopSpeaking();
              onClose();
            }}
            className="tap w-9 h-9 rounded-full bg-[#16161E] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {turns.length === 0 && !loading && (
            <div className="space-y-3">
              <div className="p-3.5 rounded-2xl bg-[#121216] border border-[#1F1F26] text-xs text-[#C4C4CE] leading-relaxed">
                Hello! Ask me anything about <strong>Computers, Excel, Typing, BPO Calls, Emails, English Grammar, or Logistics</strong>. I explain simply in English & Marathi!
              </div>
              <div className="text-[11px] font-bold text-[#8E8E98] uppercase tracking-wider">Quick Questions</div>
              <div className="flex flex-wrap gap-2">
                {QUICK_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => ask(p)}
                    className="tap px-3 py-2 rounded-2xl bg-[#15151E] border border-[#262636] text-xs text-[#F5F5F7] text-left hover:border-[#8B5CF6]"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}

          {loading && (
            <div className="p-4 rounded-2xl bg-[#14141F] border border-[#8B5CF6]/40 text-xs text-[#C4B5FD] flex items-center gap-2">
              <Sparkles className="w-4 h-4 animate-pulse" />
              Thinking in Simple English & Marathi...
            </div>
          )}

          {err && (
            <div className="p-3 rounded-2xl bg-[#260D14] border border-[#5B1D2C] text-xs text-[#FDA4AF]">
              {err}
            </div>
          )}

          {turns.map((t, i) => (
            <div key={i} className="space-y-2 p-3.5 rounded-2xl bg-[#121216] border border-[#1F1F26]">
              <div className="text-xs font-bold text-[#38BDF8]">Q: {t.q}</div>
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase text-[#8E8E98]">Simple English</span>
                  <button
                    type="button"
                    onClick={() => toggleSpeak(`en_${i}`, t.en, 'en')}
                    className="text-[10.5px] font-semibold text-[#38BDF8] flex items-center gap-1"
                  >
                    {speakingKey === `en_${i}` ? <Square className="w-3 h-3 fill-current" /> : <Volume2 className="w-3.5 h-3.5" />}
                    {speakingKey === `en_${i}` ? 'Stop' : 'Hear'}
                  </button>
                </div>
                <p className="text-[13px] text-[#F5F5F7] leading-relaxed whitespace-pre-wrap">{t.en}</p>
              </div>
              <div className="pt-2 border-t border-[#1D1D27] space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase text-[#F472B6]">Marathi</span>
                  <button
                    type="button"
                    onClick={() => toggleSpeak(`mr_${i}`, t.mr, 'mr')}
                    className="text-[10.5px] font-semibold text-[#F472B6] flex items-center gap-1"
                  >
                    {speakingKey === `mr_${i}` ? <Square className="w-3 h-3 fill-current" /> : <Volume2 className="w-3.5 h-3.5" />}
                    {speakingKey === `mr_${i}` ? 'Stop' : 'Hear'}
                  </button>
                </div>
                <p className="text-[13.5px] text-[#F5F5F7] leading-relaxed whitespace-pre-wrap">{t.mr}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(input);
          }}
          className="safe-bottom p-3 border-t border-[#18181F] bg-[#07070A] flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask any doubt..."
            className="flex-1 h-11 px-3.5 rounded-full bg-[#121216] border border-[#1F1F26] text-sm focus:outline-none focus:border-[#8B5CF6]"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="tap w-11 h-11 rounded-full nls-grad-bg flex items-center justify-center shrink-0 disabled:opacity-40"
          >
            <Send className="w-4 h-4 text-white" />
          </button>
        </form>
      </div>
    </div>
  );
}
