import React, { useRef, useState } from 'react';
import { X, Camera, Sparkles, CheckCircle2, AlertCircle } from 'lucide-react';
import { AttendanceRecord, AttendanceStatus, Batch, User } from '../types';
import { compressImage, haptic, todayISO, uid } from '../lib/utils';
import {
  parseManualRegisterText,
  ScannedAttendanceRow,
  scanAttendancePhotoWithGemini,
} from '../lib/aiScanner';

export function AttendanceScannerModal({
  open,
  batches,
  students,
  geminiApiKey,
  onClose,
  onApplyAttendance,
}: {
  open: boolean;
  batches: Batch[];
  students: User[];
  geminiApiKey?: string;
  onClose: () => void;
  onApplyAttendance: (records: AttendanceRecord[], summary: string) => void;
}) {
  const [batchId, setBatchId] = useState(batches[0]?.id || 'b_ites_1');
  const [date, setDate] = useState(todayISO());
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [manualText, setManualText] = useState('');
  const [rows, setRows] = useState<ScannedAttendanceRow[]>([]);
  const [statusMsg, setStatusMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const batchStudents = students.filter((s) => s.batchId === batchId);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setStatusMsg('');
    try {
      const comp = await compressImage(file, 1400, 350);
      setPhotoPreview(comp.dataUrl);
      const res = await scanAttendancePhotoWithGemini(comp.dataUrl, batchStudents, geminiApiKey || '');
      setDate(res.date);
      setRows(res.rows);
      setStatusMsg(res.summary);
      haptic(14);
    } catch (err: any) {
      setStatusMsg(`Scan error: ${err?.message || 'network issue'}. You can retry or paste lines below.`);
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleParseText = () => {
    if (!manualText.trim()) return;
    const res = parseManualRegisterText(manualText, date, batchStudents);
    setRows(res.rows);
    setStatusMsg(res.summary);
    haptic(10);
  };

  const updateRowStatus = (idx: number, status: AttendanceStatus) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, status } : r)));
  };

  const updateRowStudent = (idx: number, studentId: string) => {
    const st = students.find((s) => s.id === studentId);
    setRows((prev) =>
      prev.map((r, i) =>
        i === idx
          ? { ...r, matchedStudentId: st?.id || null, matchedStudentName: st?.name || null, confidence: 'high' }
          : r
      )
    );
  };

  const applyAll = () => {
    const matched = rows.filter((r) => r.matchedStudentId);
    if (matched.length === 0) {
      setStatusMsg('Match at least one student row before applying.');
      return;
    }
    const recs: AttendanceRecord[] = matched.map((r) => ({
      id: uid('att'),
      studentId: r.matchedStudentId!,
      batchId,
      date,
      status: r.status,
      hoursLogged: r.status === 'present' ? 6 : r.status === 'late' ? 5 : 0,
      reason: r.status === 'absent' || r.status === 'leave' ? 'From attendance register scan' : undefined,
      stationName: 'Attendance Register Scan',
      source: 'ai_register_scan',
    }));
    onApplyAttendance(recs, `Marked ${recs.length} student(s) for ${date} from Attendance Book!`);
    haptic(20);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/92 flex items-end sm:items-center justify-center p-2 nls-fade-in">
      <div className="w-full max-w-[460px] max-h-[92vh] overflow-y-auto bg-[#0B0B0D] border border-[#1F1F26] rounded-3xl p-4 space-y-3.5 nls-slide-up">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-2xl nls-grad-bg flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 text-white" />
            </span>
            <div>
              <h3 className="text-base font-extrabold">AI Attendance Book Scanner</h3>
              <p className="text-[11px] text-[#8E8E98]">Upload diary/register page to auto-mark past attendance</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="tap w-9 h-9 rounded-full bg-[#16161E] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Batch & Date */}
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[10px] text-[#8E8E98] mb-1">Batch</label>
            <select
              value={batchId}
              onChange={(e) => {
                setBatchId(e.target.value);
                setRows([]);
              }}
              className="w-full h-10 px-2.5 rounded-xl bg-[#121216] border border-[#1F1F26] text-xs"
            >
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] text-[#8E8E98] mb-1">Date (Auto-detected)</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full h-10 px-2.5 rounded-xl bg-[#121216] border border-[#1F1F26] text-xs"
            />
          </div>
        </div>

        {/* Photo Upload Button */}
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          className="tap w-full h-12 rounded-2xl nls-grad-bg text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <Camera className="w-4 h-4" />
          {busy ? 'Scanning Register Page...' : 'Take / Upload Attendance Book Photo'}
        </button>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />

        {photoPreview && (
          <img src={photoPreview} alt="Register page" className="w-full max-h-44 object-contain rounded-2xl bg-black border border-[#1F1F26]" />
        )}

        {/* Quick Text Paste Fallback */}
        <div className="p-3 rounded-2xl bg-[#121216] border border-[#1F1F26] space-y-2">
          <div className="text-[11px] font-semibold text-[#A1A1AA]">Or paste register lines directly:</div>
          <textarea
            rows={2}
            value={manualText}
            onChange={(e) => setManualText(e.target.value)}
            placeholder={'Aarti Jadhav - P\nRohan Pawar - A'}
            className="w-full p-2.5 rounded-xl bg-[#0B0B0D] border border-[#1F1F26] text-xs resize-none"
          />
          <button
            type="button"
            onClick={handleParseText}
            className="tap w-full h-9 rounded-xl bg-[#191926] border border-[#2C2C3C] text-xs font-semibold text-[#A78BFA]"
          >
            Parse Text Lines
          </button>
        </div>

        {statusMsg && (
          <div className="flex items-start gap-2 p-2.5 rounded-xl bg-[#121928] border border-[#38BDF8]/40 text-[11px] text-[#BAE6FD]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{statusMsg}</span>
          </div>
        )}

        {/* Editable Verification Table */}
        {rows.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-bold text-[#F5F5F7]">
              Review Detected Attendance ({rows.length} students)
            </div>
            {rows.map((r, i) => (
              <div
                key={i}
                className="p-2.5 rounded-2xl bg-[#121216] border border-[#1F1F26] space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <select
                    value={r.matchedStudentId || ''}
                    onChange={(e) => updateRowStudent(i, e.target.value)}
                    className="flex-1 h-8 px-2 rounded-lg bg-[#0B0B0D] border border-[#242430] text-xs"
                  >
                    <option value="">-- Match Student ({r.rawName}) --</option>
                    {batchStudents.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.rollNo})
                      </option>
                    ))}
                  </select>
                  <span
                    className={`text-[9.5px] font-bold uppercase px-1.5 py-0.5 rounded ${
                      r.confidence === 'high'
                        ? 'bg-[#082B1E] text-[#34D399]'
                        : r.confidence === 'medium'
                        ? 'bg-[#2E2009] text-[#FBBF24]'
                        : 'bg-[#2C0F16] text-[#FB7185]'
                    }`}
                  >
                    {r.confidence}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {(['present', 'absent', 'late', 'leave'] as AttendanceStatus[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => updateRowStatus(i, st)}
                      className={`py-1.5 rounded-lg text-[10.5px] font-bold capitalize border ${
                        r.status === st
                          ? st === 'present'
                            ? 'bg-[#083020] border-[#10B981] text-[#34D399]'
                            : st === 'absent'
                            ? 'bg-[#331018] border-[#EF4444] text-[#FDA4AF]'
                            : 'bg-[#2E2009] border-[#F59E0B] text-[#FBBF24]'
                          : 'bg-[#0B0B0D] border-[#1F1F26] text-[#8E8E98]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={applyAll}
              className="tap w-full h-12 rounded-2xl nls-grad-bg text-white font-bold text-sm flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              Apply Attendance to All Students
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
