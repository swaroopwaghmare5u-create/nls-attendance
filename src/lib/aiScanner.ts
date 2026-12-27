import { AttendanceStatus, User } from '../types';
import { todayISO } from './utils';
import { fetchWithTimeout, logEvent } from './runtime';

export interface ScannedAttendanceRow {
  rawName: string;
  matchedStudentId: string | null;
  matchedStudentName: string | null;
  status: AttendanceStatus;
  confidence: 'high' | 'medium' | 'low';
}

export interface ScannedRegisterResult {
  date: string;
  rows: ScannedAttendanceRow[];
  source: 'gemini_vision' | 'text_parser' | 'demo_sample';
  summary: string;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

/**
 * Gemini API Failover Pool (loaded from VITE_GEMINI_KEYS env var + Trainer Settings)
 * Automatically rotates to the next key if one hits daily quota (429), rate limit, or error.
 */
const DEFAULT_GEMINI_KEYS: string[] = String((import.meta as any).env?.VITE_GEMINI_KEYS || '')
  .split(/[,\s]+/)
  .map((k) => k.trim())
  .filter(Boolean);

const GEMINI_MODEL = 'gemini-3-flash-preview';
let activeKeyIdx = 0;

function collectKeys(extraKey?: string): string[] {
  const list: string[] = [];
  if (extraKey) {
    extraKey
      .split(/[,\s]+/)
      .map((k) => k.trim())
      .filter(Boolean)
      .forEach((k) => list.push(k));
  }
  const envRaw = (import.meta as any).env?.VITE_GEMINI_API_KEYS || (import.meta as any).env?.VITE_GEMINI_API_KEY || '';
  if (envRaw) {
    String(envRaw)
      .split(/[,\s]+/)
      .map((k) => k.trim())
      .filter(Boolean)
      .forEach((k) => list.push(k));
  }
  DEFAULT_GEMINI_KEYS.forEach((k) => list.push(k));
  return Array.from(new Set(list));
}

async function callGeminiWithFailover(
  parts: any[],
  extraKey?: string,
  temperature = 0.25
): Promise<string> {
  const keys = collectKeys(extraKey);
  if (keys.length === 0) throw new Error('NO_API_KEY');

  let lastError = 'All AI keys failed';
  for (let attempt = 0; attempt < keys.length; attempt++) {
    const idx = (activeKeyIdx + attempt) % keys.length;
    const key = keys[idx];
    try {
      const res = await fetchWithTimeout(
        `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(key)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: { temperature },
          }),
        },
        18000
      );

      if (res.ok) {
        activeKeyIdx = idx; // stick with working key for speed
        const data = await res.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
        if (text) return text;
        lastError = 'Empty AI response';
        continue;
      }

      lastError = `HTTP ${res.status}`;
      // Rotate immediately on 429 quota / 403 / 5xx
      if (res.status === 429 || res.status === 403 || res.status >= 500) {
        continue;
      }
    } catch (err: any) {
      lastError = err?.message || 'Network error';
      logEvent('WARN', 'ai', 'Key attempt failed', { idx });
    }
  }
  throw new Error(lastError);
}

function parseJsonSafe(raw: string): any {
  const clean = raw.replace(/```json/gi, '').replace(/```/g, '').trim();
  const objMatch = clean.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
  return JSON.parse(objMatch ? objMatch[0] : clean);
}

function matchStudent(
  rawName: string,
  students: User[]
): { id: string | null; name: string | null; confidence: 'high' | 'medium' | 'low' } {
  const clean = rawName.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
  if (!clean) return { id: null, name: null, confidence: 'low' };

  const exact = students.find((s) => s.name.toLowerCase() === clean || s.rollNo.toLowerCase() === clean);
  if (exact) return { id: exact.id, name: exact.name, confidence: 'high' };

  const first = clean.split(/\s+/)[0];
  const partial = students.find(
    (s) =>
      s.name.toLowerCase().includes(clean) ||
      clean.includes(s.name.toLowerCase()) ||
      (first.length >= 3 && s.name.toLowerCase().startsWith(first))
  );
  if (partial) return { id: partial.id, name: partial.name, confidence: 'medium' };
  return { id: null, name: null, confidence: 'low' };
}

function normalizeStatus(raw: string): AttendanceStatus {
  const s = raw.trim().toLowerCase();
  if (s === 'p' || s.startsWith('pres') || s === '✓' || s === '✔' || s === 'yes' || s === '1') return 'present';
  if (s === 'a' || s.startsWith('abs') || s === 'x' || s === '✗' || s === 'no' || s === '0') return 'absent';
  if (s === 'l' || s.startsWith('lat')) return 'late';
  if (s.startsWith('leav') || s === 'sl' || s === 'cl') return 'leave';
  return 'present';
}

/**
 * Gemini Vision OCR for handwritten attendance register / diary photos
 */
export async function scanAttendancePhotoWithGemini(
  imageDataUrl: string,
  students: User[],
  apiKey?: string
): Promise<ScannedRegisterResult> {
  const base64 = imageDataUrl.includes(',') ? imageDataUrl.split(',')[1] : imageDataUrl;
  const mimeMatch = imageDataUrl.match(/^data:([^;]+);base64,/);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';

  const rosterHint = students.map((s) => `${s.name} (${s.rollNo})`).join(', ');
  const prompt = `You are reading a handwritten or printed classroom attendance book / diary page photo.
Known students in this batch: ${rosterHint}.
Carefully find:
1. The date written at the top of the page (convert to YYYY-MM-DD, fallback "${todayISO()}" if unreadable).
2. Every student row with name and attendance mark (present, absent, late, or leave).
Respond ONLY with valid JSON:
{"date":"YYYY-MM-DD","entries":[{"name":"Student Name","status":"present|absent|late|leave"}]}`;

  const rawText = await callGeminiWithFailover(
    [{ text: prompt }, { inline_data: { mime_type: mimeType, data: base64 } }],
    apiKey,
    0.1
  );
  const parsed = parseJsonSafe(rawText);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(parsed.date || '')) ? parsed.date : todayISO();
  const entries: any[] = Array.isArray(parsed.entries) ? parsed.entries : [];

  const rows: ScannedAttendanceRow[] = entries.map((e) => {
    const rawName = String(e.name || '').trim();
    const matched = matchStudent(rawName, students);
    return {
      rawName,
      matchedStudentId: matched.id,
      matchedStudentName: matched.name,
      status: normalizeStatus(String(e.status || 'present')),
      confidence: matched.confidence,
    };
  });

  return {
    date,
    rows,
    source: 'gemini_vision',
    summary: `AI read ${rows.length} student row(s) for ${date}.`,
  };
}

export function parseManualRegisterText(text: string, date: string, students: User[]): ScannedRegisterResult {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const rows: ScannedAttendanceRow[] = [];
  for (const line of lines) {
    const m = line.match(/^(.+?)[\s,:\-–]+(present|absent|late|leave|p|a|l|yes|no|✓|✔|✗|x)$/i);
    const rawName = m ? m[1].trim() : line;
    const rawStatus = m ? m[2] : 'present';
    const matched = matchStudent(rawName, students);
    rows.push({
      rawName,
      matchedStudentId: matched.id,
      matchedStudentName: matched.name,
      status: normalizeStatus(rawStatus),
      confidence: matched.confidence,
    });
  }
  return {
    date: date || todayISO(),
    rows,
    source: 'text_parser',
    summary: `Parsed ${rows.length} line(s) for ${date || todayISO()}. Review & apply.`,
  };
}

/** Generate extra simple English + Marathi explanation for any Syllabus topic */
export async function generateExtraSimpleSummary(
  topicTitle: string,
  apiKey?: string
): Promise<{ en: string; mr: string }> {
  const prompt = `Explain this ITES/BPO training topic for a 10th-pass student in very simple words with one real Indian office example:
Topic: "${topicTitle}"
Return ONLY valid JSON: {"en":"simple English explanation + real office example in 3-4 short sentences","mr":"simple Marathi explanation + real office example in 3-4 short sentences"}`;

  const text = await callGeminiWithFailover([{ text: prompt }], apiKey, 0.35);
  const parsed = parseJsonSafe(text);
  return { en: String(parsed.en || ''), mr: String(parsed.mr || '') };
}

/** Generate 3 quick MCQ questions for a syllabus topic */
export async function generateTopicQuiz(
  topicTitle: string,
  apiKey?: string
): Promise<QuizQuestion[]> {
  const prompt = `Create 3 super simple multiple-choice quiz questions for a 10th-pass vocational student on this topic:
Topic: "${topicTitle}"
Return ONLY valid JSON array:
[{"question":"...","options":["A","B","C","D"],"correctIndex":0,"explanation":"1 short simple sentence"}]`;

  const text = await callGeminiWithFailover([{ text: prompt }], apiKey, 0.3);
  const parsed = parseJsonSafe(text);
  if (!Array.isArray(parsed)) return [];
  return parsed.slice(0, 3).map((q: any) => ({
    question: String(q.question || ''),
    options: Array.isArray(q.options) ? q.options.slice(0, 4).map(String) : [],
    correctIndex: Number(q.correctIndex) || 0,
    explanation: String(q.explanation || ''),
  }));
}

/** NLS AI Study Buddy — answers any student doubt in Simple English + Marathi */
export async function askAiStudyBuddy(
  question: string,
  apiKey?: string
): Promise<{ en: string; mr: string }> {
  const prompt = `You are "NLS AI Buddy", a friendly, patient teacher for 10th/12th-pass vocational students learning ITES/BPO, computers, Excel, typing, customer calls, logistics, and spoken English.
Student question: "${question}"
Answer in very easy, encouraging, short sentences. Return ONLY valid JSON:
{"en":"Clear simple English answer (max 5 short lines)","mr":"Clear simple Marathi answer (max 5 short lines)"}`;

  const text = await callGeminiWithFailover([{ text: prompt }], apiKey, 0.35);
  const parsed = parseJsonSafe(text);
  return { en: String(parsed.en || ''), mr: String(parsed.mr || '') };
}

/** AI English Polisher — turns rough student typing into clear, polite workplace English */
export async function polishEnglishText(
  roughText: string,
  apiKey?: string
): Promise<{ improved: string; tip: string }> {
  const prompt = `Rewrite this student's rough English into polite, clear, simple workplace English (keep it easy and natural, not fancy):
Text: "${roughText}"
Return ONLY valid JSON: {"improved":"...","tip":"1 short simple English tip explaining what improved"}`;

  const text = await callGeminiWithFailover([{ text: prompt }], apiKey, 0.25);
  const parsed = parseJsonSafe(text);
  return { improved: String(parsed.improved || roughText), tip: String(parsed.tip || '') };
}

export interface NotebookMistake {
  wrong: string;
  right: string;
  reason: string;
}

export interface NotebookAnalysis {
  mistakeCount: number;
  mistakes: NotebookMistake[];
  structuredEn: string;
  marathi: string;
}

/**
 * Manually triggered Notebook checker:
 * Turns raw spoken/typed note into a structured paragraph, counts EXACT grammar mistakes,
 * lists wrong -> right fixes, and gives simple Marathi explanation.
 */
export async function analyzeNotebookNote(
  rawNote: string,
  apiKey?: string
): Promise<NotebookAnalysis> {
  const prompt = `You are a kind, accurate English teacher checking a student's raw spoken/typed notebook text.
Student's note: """${rawNote}"""
Tasks:
1. Find every clear grammar, spelling, tense, or punctuation mistake. Count them accurately in mistakeCount.
2. Rewrite the full note as one neat, structured, natural, simple English paragraph (keep ALL the student's ideas intact).
3. Write a simple Marathi explanation/meaning of the corrected paragraph.
Return ONLY valid JSON:
{
  "mistakes": [{"wrong":"exact wrong word/phrase","right":"corrected form","reason":"very short simple reason"}],
  "structuredEn": "clean structured paragraph in simple English",
  "marathi": "simple Marathi translation/meaning of the corrected paragraph"
}`;

  const text = await callGeminiWithFailover([{ text: prompt }], apiKey, 0.2);
  const parsed = parseJsonSafe(text);
  const mistakes: NotebookMistake[] = Array.isArray(parsed.mistakes)
    ? parsed.mistakes
        .filter((m: any) => m && m.wrong && m.right)
        .map((m: any) => ({
          wrong: String(m.wrong),
          right: String(m.right),
          reason: String(m.reason || 'Grammar / spelling fix'),
        }))
    : [];

  return {
    mistakeCount: mistakes.length,
    mistakes,
    structuredEn: String(parsed.structuredEn || rawNote),
    marathi: String(parsed.marathi || ''),
  };
}

export function getActiveKeyCount(extraKey?: string): number {
  return collectKeys(extraKey).length;
}

/** Download CSV report */
export function downloadCsvFile(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escape = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
