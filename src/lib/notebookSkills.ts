import { NotebookNote, SkillRecord, StreamType } from '../types';
import { defaultSkillsForStream } from './seed';
import { todayISO } from './utils';

export function countWords(text: string): number {
  const clean = (text || '').trim();
  if (!clean) return 0;
  return clean.split(/\s+/).filter(Boolean).length;
}

/**
 * Simple, transparent grammar accuracy score for a checked note:
 * e.g. 2 mistakes in 20 words = 90% accuracy.
 */
export function computeNoteAccuracy(rawText: string, mistakeCount: number): number {
  const words = Math.max(countWords(rawText), 6);
  const ratio = 1 - Math.max(0, mistakeCount) / words;
  return Math.max(10, Math.min(100, Math.round(ratio * 100)));
}

export interface NotebookSkillStats {
  noteCount: number;
  totalWords: number;
  checkedCount: number;
  totalMistakes: number;
  avgAccuracy: number | null;
  latestAccuracy: number | null;
  latestNoteTitle: string;
}

export function computeNotebookStats(notes: NotebookNote[]): NotebookSkillStats {
  const nonEmpty = notes.filter((n) => (n.rawText || '').trim().length > 0);
  const totalWords = nonEmpty.reduce((sum, n) => sum + (n.wordCount ?? countWords(n.rawText)), 0);
  const checked = nonEmpty
    .filter((n) => Boolean(n.analysis))
    .sort((a, b) => (b.analysis?.checkedAt || b.updatedAt).localeCompare(a.analysis?.checkedAt || a.updatedAt));

  const accuracies = checked.map((n) => {
    if (typeof n.analysis?.accuracyPct === 'number') return n.analysis.accuracyPct;
    return computeNoteAccuracy(n.rawText, n.analysis?.mistakeCount ?? 0);
  });

  const totalMistakes = checked.reduce((sum, n) => sum + (n.analysis?.mistakeCount ?? 0), 0);
  const avgAccuracy = accuracies.length
    ? Math.round(accuracies.reduce((s, a) => s + a, 0) / accuracies.length)
    : null;

  return {
    noteCount: nonEmpty.length,
    totalWords,
    checkedCount: checked.length,
    totalMistakes,
    avgAccuracy,
    latestAccuracy: accuracies.length ? accuracies[0] : null,
    latestNoteTitle: checked[0]?.title || nonEmpty[0]?.title || '',
  };
}

/**
 * Automatically updates the student's "Spoken English" (ITES) or "Communication" (Logistics)
 * skill record inside the Skill Growth Tracker whenever they write or grammar-check notes.
 * Never lowers a higher score already awarded manually by the trainer.
 */
export function syncEnglishSkillFromNotes(
  skills: SkillRecord[],
  studentId: string,
  stream: StreamType,
  startDate: string,
  studentNotes: NotebookNote[]
): SkillRecord[] {
  const stats = computeNotebookStats(studentNotes);
  if (stats.totalWords === 0 && stats.checkedCount === 0) return skills;

  const targetName = stream === 'Logistics' ? 'Communication' : 'Spoken English';
  let list = [...skills];
  let idx = list.findIndex(
    (s) => s.studentId === studentId && s.skillName.toLowerCase() === targetName.toLowerCase()
  );

  // If student had no initialized skill records yet, seed default ones first
  if (idx < 0) {
    const seeded = defaultSkillsForStream(studentId, stream, startDate || todayISO());
    list = [...list, ...seeded];
    idx = list.findIndex(
      (s) => s.studentId === studentId && s.skillName.toLowerCase() === targetName.toLowerCase()
    );
  }
  if (idx < 0) return list;

  const sk = list[idx];
  // Practice volume bonus (up to +20% for writing/speaking regularly)
  const practiceBonus = Math.min(20, stats.checkedCount * 3 + Math.floor(stats.totalWords / 35));
  // Grammar accuracy bonus (scales up over 5 checked notes, up to +55%)
  const accuracyBonus =
    stats.avgAccuracy !== null
      ? Math.round((stats.avgAccuracy / 100) * 55 * Math.min(1, stats.checkedCount / 5))
      : Math.min(8, Math.floor(stats.totalWords / 25));

  const computedPct = Math.min(98, Math.round(sk.day1Pct + practiceBonus + accuracyBonus));
  const nextPct = Math.max(sk.currentPct, computedPct);
  const today = todayISO();

  const noteSummary =
    stats.checkedCount > 0 && stats.avgAccuracy !== null
      ? `Voice Notebook: ${stats.noteCount} note${stats.noteCount === 1 ? '' : 's'} • ${stats.totalWords} words • ${stats.totalMistakes} mistake${stats.totalMistakes === 1 ? '' : 's'} (${stats.avgAccuracy}% accuracy)`
      : `Voice Notebook practice: ${stats.noteCount} note${stats.noteCount === 1 ? '' : 's'} • ${stats.totalWords} words saved`;

  const history = [...(sk.history || [])];
  const lastTodayIdx = history.findIndex(
    (h) => h.date === today && h.note.startsWith('Voice Notebook')
  );
  if (lastTodayIdx >= 0) {
    history[lastTodayIdx] = { date: today, pct: nextPct, note: noteSummary };
  } else {
    history.push({ date: today, pct: nextPct, note: noteSummary });
  }

  list[idx] = {
    ...sk,
    currentPct: nextPct,
    updatedAt: new Date().toISOString(),
    history,
  };
  return list;
}
