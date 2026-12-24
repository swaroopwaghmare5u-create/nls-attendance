import React, { useState } from 'react';
import { X, Download, Printer, Share2, CheckCircle2 } from 'lucide-react';
import {
  Assignment,
  AttendanceRecord,
  Batch,
  SkillRecord,
  Submission,
  User,
} from '../types';
import { buildWhatsappShareUrl, haptic } from '../lib/utils';

export function CvModal({
  open,
  student,
  batch,
  trainerName,
  instituteName,
  attendance,
  skills,
  assignments,
  submissions,
  onClose,
}: {
  open: boolean;
  student: User;
  batch?: Batch;
  trainerName: string;
  instituteName: string;
  attendance: AttendanceRecord[];
  skills: SkillRecord[];
  assignments: Assignment[];
  submissions: Submission[];
  onClose: () => void;
}) {
  const [generating, setGenerating] = useState(false);

  if (!open) return null;

  const myAtt = attendance.filter((a) => a.studentId === student.id);
  const presentDays = myAtt.filter((a) => a.status === 'present' || a.status === 'late').length;
  const attPct = myAtt.length ? Math.round((presentDays / myAtt.length) * 100) : 100;
  const totalHours = myAtt.reduce((s, r) => s + (r.hoursLogged || 0), 0);

  const mySkills = skills.filter((s) => s.studentId === student.id);
  const completedWork = submissions
    .filter((s) => s.studentId === student.id && (s.status === 'checked' || s.status === 'pending'))
    .map((s) => {
      const a = assignments.find((x) => x.id === s.assignmentId);
      return { sub: s, title: a?.title || 'Practical Assignment' };
    });

  const streamLabel = batch?.stream === 'Logistics' ? 'Logistics & Supply Chain' : 'ITES / BPO & Customer Support';
  const careerObjective =
    batch?.stream === 'Logistics'
      ? `Dedicated and safety-focused fresher trained in Warehouse Operations, Inventory Tracking (FIFO/GRN), and Supply Chain basics at ${instituteName}. Seeking an entry-level Warehouse Executive / Logistics Associate role to contribute reliably.`
      : `Motivated and polite fresher trained in Spoken English, Customer Call Handling, Typing, Email Etiquette, and MS Office at ${instituteName}. Looking to start a rewarding career in ITES, BPO, or Back-Office Operations.`;

  const levelFor = (pct: number) =>
    pct >= 80 ? 'Proficient' : pct >= 60 ? 'Working Competency' : pct >= 40 ? 'Developing' : 'Foundation';

  const downloadPdf = async () => {
    setGenerating(true);
    haptic(16);
    try {
      const { jsPDF } = await import('jspdf');
      const doc = new jsPDF({ unit: 'pt', format: 'a4' });
      const left = 48;
      const right = 547;
      let y = 56;

      // Clean ATS White Header
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(22);
      doc.setTextColor(17, 24, 39);
      doc.text(student.name.toUpperCase(), left, y);
      y += 20;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10.5);
      doc.setTextColor(75, 85, 99);
      doc.text(
        `Mobile: +91 ${student.phone}  |  Location: ${student.area || 'Thane, Maharashtra'}  |  ID: ${student.rollNo}`,
        left,
        y
      );
      y += 14;
      doc.setDrawColor(17, 24, 39);
      doc.setLineWidth(1.2);
      doc.line(left, y, right, y);
      y += 24;

      // Objective
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(17, 24, 39);
      doc.text('CAREER OBJECTIVE', left, y);
      y += 15;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(55, 65, 81);
      const objLines = doc.splitTextToSize(careerObjective, right - left);
      doc.text(objLines, left, y);
      y += objLines.length * 14 + 14;

      // Training Summary
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(17, 24, 39);
      doc.text('VOCATIONAL TRAINING SUMMARY', left, y);
      y += 15;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.text(`${instituteName} — ${batch?.name || ''} (${streamLabel})`, left, y);
      y += 14;
      doc.text(
        `Verified Attendance: ${attPct}%   |   Practical Hours Logged: ${totalHours.toFixed(1)} hrs   |   Start Date: ${student.startDate}`,
        left,
        y
      );
      y += 26;

      // Verified Skill Upgrades
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('VERIFIED SKILL UPGRADES (DAY 1 TO PRESENT)', left, y);
      y += 16;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      for (const sk of mySkills) {
        const gain = Math.max(0, sk.currentPct - sk.day1Pct);
        doc.text(
          `•  ${sk.skillName} — ${levelFor(sk.currentPct)} (${sk.day1Pct}% → ${sk.currentPct}%, +${gain}% growth)`,
          left + 6,
          y
        );
        y += 15;
      }
      y += 12;

      // Completed Practical Work
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('COMPLETED PRACTICAL WORK & ASSIGNMENTS', left, y);
      y += 16;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      const workList = completedWork.length
        ? completedWork.slice(0, 6)
        : [{ title: `${streamLabel} Foundation Exercises & Mock Practice`, sub: null as any }];
      for (const item of workList) {
        doc.text(`•  ${item.title}${item.sub?.status === 'checked' ? ' (Trainer Verified)' : ''}`, left + 6, y);
        y += 15;
      }
      y += 26;

      // Trainer Verification Footer
      doc.setDrawColor(209, 213, 219);
      doc.line(left, y, right, y);
      y += 18;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(17, 24, 39);
      doc.text('TRAINER VERIFICATION', left, y);
      y += 14;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(75, 85, 99);
      doc.text(
        `Verified by: ${trainerName}  |  ${instituteName}  |  Status: Active / Placement Ready`,
        left,
        y
      );

      doc.save(`${student.name.replace(/\s+/g, '_')}_NLS_Resume.pdf`);
    } finally {
      setGenerating(false);
    }
  };

  const shareText = `Hello! Sharing the verified vocational training CV of ${student.name} (${batch?.name || 'NLS'}, Attendance: ${attPct}%, ${totalHours.toFixed(1)} practical hrs) — trained at ${instituteName}. Contact: +91 ${student.phone}`;

  return (
    <div className="fixed inset-0 z-50 bg-black/95 flex flex-col p-3 nls-fade-in">
      {/* Top Toolbar */}
      <div className="flex items-center justify-between gap-2 pb-3 max-w-[780px] w-full mx-auto">
        <div className="min-w-0">
          <div className="text-sm font-bold text-[#F5F5F7] truncate">Auto-Generated A4 Resume</div>
          <div className="text-[11px] text-[#8E8E98]">ATS-Friendly White Printable Template</div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="tap w-9 h-9 rounded-full bg-[#16161E] flex items-center justify-center shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable White A4 Resume Sheet */}
      <div className="flex-1 overflow-y-auto pb-4">
        <div
          id="cv-printable-sheet"
          className="bg-white text-gray-900 rounded-2xl max-w-[720px] mx-auto p-6 sm:p-10 shadow-2xl space-y-5"
        >
          <header className="border-b-2 border-gray-900 pb-3">
            <h1 className="text-2xl font-extrabold tracking-tight text-gray-900 uppercase">
              {student.name}
            </h1>
            <p className="text-xs text-gray-600 mt-1">
              +91 {student.phone} &nbsp;|&nbsp; {student.area || 'Thane, Maharashtra'} &nbsp;|&nbsp; Roll No: {student.rollNo}
            </p>
          </header>

          <section>
            <h2 className="text-[11px] font-extrabold tracking-widest text-gray-900 uppercase mb-1.5">
              Career Objective
            </h2>
            <p className="text-[13px] text-gray-700 leading-relaxed">{careerObjective}</p>
          </section>

          <section>
            <h2 className="text-[11px] font-extrabold tracking-widest text-gray-900 uppercase mb-1.5">
              Training Summary
            </h2>
            <div className="text-[13px] text-gray-800 space-y-1">
              <div className="font-semibold">
                {instituteName} — {batch?.name} ({streamLabel})
              </div>
              <div className="text-xs text-gray-600 flex flex-wrap gap-x-4 gap-y-1">
                <span>
                  Verified Attendance: <strong className="text-gray-900">{attPct}%</strong>
                </span>
                <span>
                  Practical Hours: <strong className="text-gray-900">{totalHours.toFixed(1)} hrs</strong>
                </span>
                <span>
                  Started: <strong className="text-gray-900">{student.startDate}</strong>
                </span>
              </div>
            </div>
          </section>

          <section>
            <h2 className="text-[11px] font-extrabold tracking-widest text-gray-900 uppercase mb-2">
              Verified Skill Upgrades (Day 1 → Current)
            </h2>
            <div className="grid sm:grid-cols-2 gap-2">
              {mySkills.map((sk) => {
                const gain = Math.max(0, sk.currentPct - sk.day1Pct);
                return (
                  <div
                    key={sk.id}
                    className="p-2.5 rounded-lg border border-gray-200 bg-gray-50 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-bold text-gray-900">{sk.skillName}</div>
                      <div className="text-[11px] text-gray-600">
                        {levelFor(sk.currentPct)} • {sk.day1Pct}% → {sk.currentPct}%
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10.5px]">
                      +{gain}%
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          <section>
            <h2 className="text-[11px] font-extrabold tracking-widest text-gray-900 uppercase mb-1.5">
              Completed Practical Work & Assignments
            </h2>
            <ul className="list-disc pl-5 text-[13px] text-gray-700 space-y-1">
              {completedWork.length > 0 ? (
                completedWork.slice(0, 6).map((item, i) => (
                  <li key={i}>
                    {item.title}{' '}
                    {item.sub.status === 'checked' && (
                      <span className="text-[11px] text-emerald-700 font-semibold">(Verified)</span>
                    )}
                  </li>
                ))
              ) : (
                <li>{streamLabel} practical assignments & mock exercises</li>
              )}
            </ul>
          </section>

          <footer className="border-t border-gray-300 pt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-600">
            <div className="flex items-center gap-1.5 font-semibold text-gray-800">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              Verified by {trainerName}
            </div>
            <div>{instituteName} • Placement Ready</div>
          </footer>
        </div>
      </div>

      {/* Bottom Export Actions */}
      <div className="safe-bottom pt-2 max-w-[720px] w-full mx-auto grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={downloadPdf}
          disabled={generating}
          className="tap col-span-2 h-12 rounded-2xl nls-grad-bg text-white font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <Download className="w-4 h-4" />
          {generating ? 'Building PDF...' : 'Download PDF Resume'}
        </button>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => window.print()}
            className="tap h-12 rounded-2xl bg-[#16161E] border border-[#282834] flex items-center justify-center"
            title="Print A4"
          >
            <Printer className="w-4 h-4 text-[#F5F5F7]" />
          </button>
          <a
            href={buildWhatsappShareUrl(shareText)}
            target="_blank"
            rel="noreferrer"
            className="tap h-12 rounded-2xl bg-[#0C2E1E] border border-[#10B981]/50 flex items-center justify-center"
            title="Share on WhatsApp"
          >
            <Share2 className="w-4 h-4 text-[#34D399]" />
          </a>
        </div>
      </div>
    </div>
  );
}
