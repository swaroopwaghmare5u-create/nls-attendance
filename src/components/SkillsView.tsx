import React, { useState } from 'react';
import { TrendingUp, Award, ChevronDown, ChevronUp, X, BookMarked } from 'lucide-react';
import { Batch, NotebookNote, SkillRecord, User } from '../types';
import { computeNotebookStats } from '../lib/notebookSkills';
import { formatShortDate } from '../lib/utils';

export function SkillsModal({
  open,
  user,
  batch,
  skills,
  notebookNotes = [],
  darkMode = false,
  onClose,
}: {
  open: boolean;
  user: User;
  batch?: Batch;
  skills: SkillRecord[];
  notebookNotes?: NotebookNote[];
  darkMode?: boolean;
  onClose: () => void;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  if (!open) return null;

  const mySkills = skills.filter((s) => s.studentId === user.id);
  const myNotes = notebookNotes.filter((n) => n.studentId === user.id);
  const nbStats = computeNotebookStats(myNotes);
  const avgStart = mySkills.length
    ? Math.round(mySkills.reduce((sum, s) => sum + s.day1Pct, 0) / mySkills.length)
    : 0;
  const avgNow = mySkills.length
    ? Math.round(mySkills.reduce((sum, s) => sum + s.currentPct, 0) / mySkills.length)
    : 0;
  const totalGain = Math.max(0, avgNow - avgStart);

  return (
    <div className={`${darkMode ? 'nls-dark-shell text-[#F5F5F7]' : 'nls-light-shell'} fixed inset-0 z-50 bg-black/92 flex items-end sm:items-center justify-center p-2 nls-fade-in`}>
      <div className="w-full max-w-[460px] max-h-[90vh] overflow-y-auto bg-[#0B0B0D] border border-[#1F1F26] rounded-3xl p-4 space-y-4 nls-slide-up">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold text-[#F5F5F7]">Skill Growth Tracker</h2>
            <p className="text-xs text-[#8E8E98]">Day 1 → Today ({batch?.stream || 'Vocational'})</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-full bg-[#082B1E] border border-[#10B981]/50 text-[#34D399] text-xs font-bold flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5" />+{totalGain}%
            </span>
            <button
              type="button"
              onClick={onClose}
              className="tap w-9 h-9 rounded-full bg-[#16161E] border border-[#262634] text-[#F5F5F7] flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 rounded-3xl bg-[#121216] border border-[#1F1F26]">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[#8E8E98] font-semibold">
                Overall Career Readiness
              </div>
              <div className="flex items-baseline gap-2.5 mt-1">
                <span className="text-3xl font-extrabold text-[#F5F5F7]">{avgNow}%</span>
                <span className="text-xs font-semibold text-[#8E8E98]">from {avgStart}% Day 1</span>
              </div>
            </div>
            <div className="w-12 h-12 rounded-2xl nls-grad-bg flex items-center justify-center shrink-0">
              <Award className="w-6 h-6 text-white" />
            </div>
          </div>
          <div className="w-full h-3 rounded-full bg-[#1D1D27] mt-4 overflow-hidden">
            <div className="h-full rounded-full nls-grad-bg" style={{ width: `${Math.min(100, avgNow)}%` }} />
          </div>
        </div>

        {/* Auto-synced Voice Notebook English & Speaking Summary */}
        <div
          className="p-3.5 rounded-2xl border border-[#D97757]/30 space-y-2.5"
          style={{
            background: darkMode
              ? 'linear-gradient(135deg, #1E1310 0%, #15121A 100%)'
              : 'linear-gradient(135deg, #FFF5EF 0%, #FFF9F5 100%)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-[#D97757] text-white flex items-center justify-center shrink-0">
                <BookMarked className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-[#F5F5F7]">Voice Notebook English Stats</div>
                <div className="text-[10.5px] text-[#8E8E98]">
                  Auto-updates {batch?.stream === 'Logistics' ? 'Communication' : 'Spoken English'}
                </div>
              </div>
            </div>
            <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-[#1B1A1D] text-white text-[11px] font-bold">
              {nbStats.avgAccuracy !== null ? `${nbStats.avgAccuracy}% Acc` : 'Active'}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-2 rounded-xl bg-[#121216] border border-[#1F1F26]">
              <div className="text-sm font-extrabold text-[#F5F5F7]">{nbStats.noteCount}</div>
              <div className="text-[9.5px] text-[#8E8E98]">Notes Saved</div>
            </div>
            <div className="p-2 rounded-xl bg-[#121216] border border-[#1F1F26]">
              <div className="text-sm font-extrabold text-[#F5F5F7]">{nbStats.totalWords}</div>
              <div className="text-[9.5px] text-[#8E8E98]">Words Practiced</div>
            </div>
            <div className="p-2 rounded-xl bg-[#121216] border border-[#1F1F26]">
              <div className="text-sm font-extrabold text-[#FB7185]">{nbStats.checkedCount ? nbStats.totalMistakes : '—'}</div>
              <div className="text-[9.5px] text-[#8E8E98]">Mistakes Tracked</div>
            </div>
          </div>
        </div>

        <div className="space-y-2.5">
          {mySkills.map((sk) => {
            const gain = Math.max(0, sk.currentPct - sk.day1Pct);
            const expanded = openId === sk.id;
            return (
              <div key={sk.id} className="rounded-2xl bg-[#121216] border border-[#1F1F26] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenId(expanded ? null : sk.id)}
                  className="w-full p-3.5 text-left"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-sm font-bold text-[#F5F5F7]">{sk.skillName}</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#082B1E] border border-[#10B981]/50 text-[#34D399] text-[11px] font-bold">
                      +{gain}% Upgraded
                    </span>
                  </div>
                  <div className="relative w-full h-2.5 rounded-full bg-[#1E1E28] overflow-hidden">
                    <div className="h-full rounded-full nls-grad-bg" style={{ width: `${Math.min(100, sk.currentPct)}%` }} />
                    <span
                      className="absolute top-0 bottom-0 w-0.5 bg-white/70"
                      style={{ left: `${Math.min(100, sk.day1Pct)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#8E8E98] mt-2">
                    <span>
                      Day 1: <strong className="text-[#C4C4CE]">{sk.day1Pct}%</strong> → Now:{' '}
                      <strong className="text-[#F5F5F7]">{sk.currentPct}%</strong>
                    </span>
                    <span className="flex items-center gap-0.5 text-[#38BDF8]">
                      Timeline {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </span>
                  </div>
                </button>
                {expanded && (
                  <div className="px-3.5 pb-3 pt-1 border-t border-[#1D1D27] space-y-2">
                    {sk.history
                      .slice()
                      .reverse()
                      .map((h, i) => (
                        <div key={i} className="flex items-start gap-2.5 text-xs">
                          <span className="w-2 h-2 rounded-full bg-[#8B5CF6] mt-1.5 shrink-0" />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-[#F5F5F7]">{h.pct}%</span>
                              <span className="text-[10.5px] text-[#8E8E98]">{formatShortDate(h.date)}</span>
                            </div>
                            <div className="text-[11px] text-[#A1A1AA]">{h.note}</div>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
