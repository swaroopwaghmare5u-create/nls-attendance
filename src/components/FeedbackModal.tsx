import React, { useEffect, useState } from 'react';
import {
  X,
  RefreshCw,
  ExternalLink,
  CheckCircle2,
  CloudOff,
  MessageSquareText,
} from 'lucide-react';
import { AppSettings, Batch, DailyFeedback, User } from '../types';
import { submitFeedbackToGoogleForm } from '../lib/googleFormSubmit';
import { formatShortDate, formatShortTime, haptic, todayISO, uid } from '../lib/utils';

const LIKED_OPTIONS = [
  'Yes, very much',
  'Yes, it was good',
  'It was okay',
  'No, it needs improvement',
];

export function FeedbackModal({
  open,
  user,
  batch,
  settings,
  feedback,
  onClose,
  onSaveLocalFeedback,
  onSyncNow,
}: {
  open: boolean;
  user: User;
  batch?: Batch;
  settings: AppSettings;
  feedback: DailyFeedback[];
  onClose: () => void;
  onSaveLocalFeedback: (entry: DailyFeedback) => void;
  onSyncNow: () => Promise<number>;
}) {
  const today = todayISO();
  const todayEntry = feedback.find((f) => f.studentId === user.id && f.date === today);

  const [rating, setRating] = useState(todayEntry?.rating || '5');
  const [likedSession, setLikedSession] = useState(todayEntry?.likedSession || 'Yes, very much');
  const [learned, setLearned] = useState(todayEntry?.learned || '');
  const [activities, setActivities] = useState(todayEntry?.activities || '');
  const [difficulties, setDifficulties] = useState(todayEntry?.difficulties || '');
  const [suggestions, setSuggestions] = useState(todayEntry?.suggestions || '');
  const [submitting, setSubmitting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    setRating(todayEntry?.rating || '5');
    setLikedSession(todayEntry?.likedSession || 'Yes, very much');
    setLearned(todayEntry?.learned || '');
    setActivities(todayEntry?.activities || '');
    setDifficulties(todayEntry?.difficulties || '');
    setSuggestions(todayEntry?.suggestions || '');
    setStatusMsg('');
  }, [open, user.id, todayEntry?.id, todayEntry?.createdAt]);

  if (!open) return null;

  const handleSync = async () => {
    setSyncing(true);
    haptic(10);
    const count = await onSyncNow();
    setSyncing(false);
    setStatusMsg(count > 0 ? `Synced ${count} new response(s)!` : 'Checked — everything is up to date.');
    setTimeout(() => setStatusMsg(''), 3500);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!learned.trim()) {
      setStatusMsg('Please write at least 1 line on what you learned today.');
      return;
    }
    setSubmitting(true);
    const entry: DailyFeedback = {
      id: todayEntry?.id || uid('fb'),
      studentId: user.id,
      date: today,
      learned: learned.trim(),
      activities: activities.trim(),
      difficulties: difficulties.trim(),
      suggestions: suggestions.trim(),
      rating,
      likedSession,
      syncedFromGoogleForm: false,
      pendingSync: !navigator.onLine,
      createdAt: new Date().toISOString(),
    };

    // Directly record into the linked Google Sheet via Google Form /formResponse
    const formRes = await submitFeedbackToGoogleForm(entry, user, batch, settings.googleFormUrl);
    const finalEntry: DailyFeedback = {
      ...entry,
      syncedFromGoogleForm: formRes.ok,
      pendingSync: !formRes.ok,
    };
    onSaveLocalFeedback(finalEntry);
    setSubmitting(false);
    haptic(18);
    setStatusMsg(
      formRes.ok
        ? 'Saved & recorded in Google Sheet! Returning home...'
        : 'Saved locally! Returning home...'
    );
    window.setTimeout(() => {
      onClose();
    }, 850);
  };

  const history = feedback
    .filter((f) => f.studentId === user.id)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6);

  return (
    <div className="fixed inset-0 z-50 bg-black/90 flex items-end sm:items-center justify-center p-2 nls-fade-in">
      <div className="w-full max-w-[460px] max-h-[92vh] overflow-y-auto bg-[#0B0B0D] border border-[#1F1F26] rounded-3xl p-4 space-y-4 nls-slide-up">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl nls-grad-bg flex items-center justify-center">
              <MessageSquareText className="w-5 h-5 text-white" />
            </span>
            <div>
              <h3 className="text-base font-bold leading-tight">Daily Feedback (EOD)</h3>
              <p className="text-[11px] text-[#8E8E98]">Saves in app & Google Sheet automatically</p>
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

        {/* Google Form + Auto-Sync Strip */}
        <div className="p-3 rounded-2xl bg-[#121216] border border-[#1F1F26] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#F5F5F7]">Google Form Auto-Sync</span>
            <button
              type="button"
              onClick={handleSync}
              disabled={syncing}
              className="tap flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1B1B24] border border-[#2C2C3B] text-[11px] font-semibold text-[#38BDF8]"
            >
              <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Syncing...' : 'Sync Now'}
            </button>
          </div>
          {settings.googleFormUrl && (
            <a
              href={settings.googleFormUrl}
              target="_blank"
              rel="noreferrer"
              className="tap w-full h-10 rounded-xl bg-[#182236] border border-[#38BDF8]/40 text-[#38BDF8] text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open Official Google Form
            </a>
          )}
          {settings.lastSyncAt && (
            <div className="text-[10px] text-[#6F6F7D]">
              Last sync: {formatShortDate(settings.lastSyncAt)}, {formatShortTime(settings.lastSyncAt)}
            </div>
          )}
        </div>

        {statusMsg && (
          <div className="flex items-center gap-2 p-2.5 rounded-xl bg-[#081F17] border border-[#10B981]/40 text-xs text-[#6EE7B7]">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        {/* In-App Form — Auto-posts straight to the linked Google Form / Sheet */}
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs text-[#A1A1AA] mb-1.5">Overall experience today (1–5)</label>
            <div className="grid grid-cols-5 gap-1.5">
              {['1', '2', '3', '4', '5'].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setRating(num)}
                  className={`tap h-9 rounded-xl text-xs font-bold border ${
                    rating === num
                      ? 'bg-[#D97757] border-[#D97757] text-white'
                      : 'bg-[#121216] border-[#1F1F26] text-[#8E8E98]'
                  }`}
                >
                  {num} ★
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#A1A1AA] mb-1.5">Did you like today's session?</label>
            <div className="grid grid-cols-2 gap-1.5">
              {LIKED_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setLikedSession(opt)}
                  className={`tap py-2 px-2 rounded-xl text-[11px] font-semibold border ${
                    likedSession === opt
                      ? 'bg-[#1B1A1D] border-transparent text-white'
                      : 'bg-[#121216] border-[#1F1F26] text-[#8E8E98]'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#A1A1AA] mb-1">1. What I learned today *</label>
            <textarea
              rows={2}
              value={learned}
              onChange={(e) => setLearned(e.target.value)}
              placeholder="e.g. Call greeting script and typing speed drill..."
              className="w-full p-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-sm text-[#F5F5F7] placeholder:text-[#555562] focus:outline-none focus:border-[#8B5CF6] resize-none"
            />
          </div>
          <div>
            <label className="block text-xs text-[#A1A1AA] mb-1">2. Activities done</label>
            <input
              type="text"
              value={activities}
              onChange={(e) => setActivities(e.target.value)}
              placeholder="e.g. Roleplay, Excel sheet, mock rack check"
              className="w-full h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-sm text-[#F5F5F7] placeholder:text-[#555562] focus:outline-none focus:border-[#8B5CF6]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#A1A1AA] mb-1">3. Difficulties faced</label>
            <input
              type="text"
              value={difficulties}
              onChange={(e) => setDifficulties(e.target.value)}
              placeholder="Any word, step, or topic that felt hard..."
              className="w-full h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-sm text-[#F5F5F7] placeholder:text-[#555562] focus:outline-none focus:border-[#8B5CF6]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#A1A1AA] mb-1">4. Suggestions</label>
            <input
              type="text"
              value={suggestions}
              onChange={(e) => setSuggestions(e.target.value)}
              placeholder="Optional note for Ma'am / Sir..."
              className="w-full h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-sm text-[#F5F5F7] placeholder:text-[#555562] focus:outline-none focus:border-[#8B5CF6]"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="tap w-full h-12 rounded-2xl nls-grad-bg text-white font-bold text-sm disabled:opacity-50"
          >
            {submitting
              ? 'Recording in Sheet...'
              : `Save & Record in Sheet ${todayEntry ? '(Update)' : ''}`}
          </button>
        </form>

        {/* Recent Entries */}
        {history.length > 0 && (
          <div className="pt-2 border-t border-[#18181F] space-y-2">
            <div className="text-xs font-bold text-[#8E8E98]">Recent Daily Log</div>
            {history.map((h) => (
              <div key={h.id} className="p-2.5 rounded-xl bg-[#121216] border border-[#1F1F26] text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#F5F5F7]">{formatShortDate(h.date)}</span>
                  <span className="flex items-center gap-1 text-[10px] text-[#34D399]">
                    {h.pendingSync ? (
                      <>
                        <CloudOff className="w-3 h-3 text-[#FBBF24]" /> Queued
                      </>
                    ) : (
                      'Synced to Sheet'
                    )}
                  </span>
                </div>
                <p className="text-[#A1A1AA] mt-0.5">{h.learned}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
