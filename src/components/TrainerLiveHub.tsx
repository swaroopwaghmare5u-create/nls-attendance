import React, { useMemo, useState } from 'react';
import {
  CalendarCheck2,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  MessageCircle,
  Phone,
  BookOpen,
  FileText,
  X,
  AlertTriangle,
  Users,
  BookMarked,
} from 'lucide-react';
import { AppDatabase, AttendanceRecord, User } from '../types';
import { computeNotebookStats } from '../lib/notebookSkills';
import { getHolidayInfo } from '../lib/attendanceRules';
import { dmThreadId } from '../lib/notifications';
import { formatShortDate, haptic, todayISO } from '../lib/utils';
import { MediaImg } from './MediaImg';

type HubMode = 'live' | 'calendar';
type LiveFilter = 'all' | 'present' | 'late' | 'early' | 'no_feedback' | 'absent_today';

export function TrainerLiveHub({
  admin,
  db,
  batchFilter,
  students,
  onOpenChatWith,
  onSelectStudent,
}: {
  admin: User;
  db: AppDatabase;
  batchFilter: string;
  students: User[];
  onOpenChatWith: (threadId: string) => void;
  onSelectStudent: (student: User) => void;
}) {
  const today = todayISO();
  const [hubMode, setHubMode] = useState<HubMode>('live');
  const [liveFilter, setLiveFilter] = useState<LiveFilter>('all');

  // Calendar state
  const [initY, initM] = today.split('-').map(Number);
  const [calYear, setCalYear] = useState(initY);
  const [calMonth, setCalMonth] = useState(initM); // 1-12
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [dateFilter, setDateFilter] = useState<'all' | 'present' | 'late' | 'early' | 'absent'>('all');

  // Fullscreen proof photo lightbox
  const [zoomPhoto, setZoomPhoto] = useState<{ url: string; label: string } | null>(null);

  const studentIds = useMemo(() => new Set(students.map((s) => s.id)), [students]);

  const batchMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const b of db.batches) m.set(b.id, b.name);
    return m;
  }, [db.batches]);

  const batchStreamMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const b of db.batches) m.set(b.id, b.stream);
    return m;
  }, [db.batches]);

  // Compute Monday–Saturday ISO list for current week Duolingo mins
  const weekMonSat = useMemo(() => {
    const now = new Date();
    const istNow = new Date(now.getTime() + 330 * 60000);
    const dayIdx = istNow.getUTCDay();
    const diffToMon = dayIdx === 0 ? -6 : 1 - dayIdx;
    const monday = new Date(istNow.getTime() + diffToMon * 86400000);
    return Array.from({ length: 6 }, (_, i) =>
      new Date(monday.getTime() + i * 86400000).toISOString().slice(0, 10)
    );
  }, []);

  // Pre-index collections once (eliminates O(N×M) N+1 scans across students)
  const studentCards = useMemo(() => {
    const todayAttByStudent = new Map<string, AttendanceRecord>();
    for (const a of db.attendance) {
      if (a.date === today) todayAttByStudent.set(a.studentId, a);
    }

    const doneTopicsByStudent = new Map<string, number>();
    for (const p of db.syllabusProgress) {
      if (p.completed) {
        doneTopicsByStudent.set(p.studentId, (doneTopicsByStudent.get(p.studentId) || 0) + 1);
      }
    }

    const duoByStudent = new Map<string, typeof db.duolingoLogs>();
    for (const l of db.duolingoLogs) {
      const arr = duoByStudent.get(l.studentId);
      if (arr) arr.push(l);
      else duoByStudent.set(l.studentId, [l]);
    }
    for (const arr of duoByStudent.values()) {
      arr.sort((a, b) => b.date.localeCompare(a.date));
    }

    const subsByStudent = new Map<string, typeof db.submissions>();
    for (const s of db.submissions) {
      const arr = subsByStudent.get(s.studentId);
      if (arr) arr.push(s);
      else subsByStudent.set(s.studentId, [s]);
    }

    const todayFbByStudent = new Map<string, (typeof db.dailyFeedback)[number]>();
    for (const f of db.dailyFeedback) {
      if (f.date === today) todayFbByStudent.set(f.studentId, f);
    }

    const notesByStudent = new Map<string, NonNullable<typeof db.notebookNotes>>();
    for (const n of db.notebookNotes || []) {
      const arr = notesByStudent.get(n.studentId);
      if (arr) arr.push(n);
      else notesByStudent.set(n.studentId, [n]);
    }

    const topicCountByStream = new Map<string, number>();
    for (const m of db.syllabus) {
      topicCountByStream.set(m.stream, (topicCountByStream.get(m.stream) || 0) + m.subModules.length);
    }

    return students.map((st) => {
      const att = todayAttByStudent.get(st.id);
      const isPresent = att?.status === 'present' || att?.status === 'late';
      const isLate = att?.status === 'late';
      const isEarly = Boolean(att?.earlyLeave);

      const stream = batchStreamMap.get(st.batchId) === 'Logistics' ? 'Logistics' : 'ITES';
      const totalTopics = topicCountByStream.get(stream) || 0;
      const doneTopics = doneTopicsByStudent.get(st.id) || 0;
      const coursePct = totalTopics ? Math.round((doneTopics / totalTopics) * 100) : 0;

      const duoLogs = duoByStudent.get(st.id) || [];
      const duoToday = duoLogs.find((l) => l.date === today);
      const duoStreak = duoLogs[0]?.streakDays || 0;
      const duoWeekMins = weekMonSat.reduce(
        (sum, iso) => sum + (duoLogs.find((l) => l.date === iso)?.minutes || 0),
        0
      );

      const assigned = db.assignments.filter(
        (a) => a.batchIds.includes(st.batchId) || a.batchIds.includes('all')
      );
      const mySubs = subsByStudent.get(st.id) || [];
      const submittedIds = new Set(mySubs.filter((s) => s.status !== 'retry').map((s) => s.assignmentId));
      const pendingTasks = assigned.filter((a) => !submittedIds.has(a.id));
      const checkedCount = mySubs.filter((s) => s.status === 'checked').length;

      const fbToday = todayFbByStudent.get(st.id);
      const nbStats = computeNotebookStats(notesByStudent.get(st.id) || []);

      return {
        student: st,
        batchName: batchMap.get(st.batchId) || '',
        att,
        isPresent,
        isLate,
        isEarly,
        doneTopics,
        totalTopics,
        coursePct,
        duoToday,
        duoStreak,
        duoWeekMins,
        assignedCount: assigned.length,
        submittedCount: assigned.length - pendingTasks.length,
        checkedCount,
        pendingTasks,
        fbToday,
        nbStats,
      };
    });
  }, [students, db, today, batchMap, batchStreamMap, weekMonSat]);

  const kpis = useMemo(() => {
    const present = studentCards.filter((c) => c.isPresent).length;
    const checkedOut = studentCards.filter((c) => Boolean(c.att?.timeOut)).length;
    const fbDone = studentCards.filter((c) => Boolean(c.fbToday)).length;
    const pendingAssign = studentCards.filter((c) => c.pendingTasks.length > 0).length;
    return { present, checkedOut, fbDone, pendingAssign };
  }, [studentCards]);

  const filteredCards = useMemo(() => {
    switch (liveFilter) {
      case 'present':
        return studentCards.filter((c) => c.isPresent);
      case 'late':
        return studentCards.filter((c) => c.isLate);
      case 'early':
        return studentCards.filter((c) => c.isEarly);
      case 'no_feedback':
        return studentCards.filter((c) => !c.fbToday);
      case 'absent_today':
        return studentCards.filter((c) => !c.isPresent);
      default:
        return studentCards;
    }
  }, [studentCards, liveFilter]);

  // Calendar aggregation for selected month
  const monthDate = new Date(calYear, calMonth - 1, 1);
  const monthLabel = monthDate.toLocaleString('en-IN', { month: 'long', year: 'numeric' });
  const daysInMonth = new Date(calYear, calMonth, 0).getDate();
  const firstWeekday = monthDate.getDay();

  const dateStatsMap = useMemo(() => {
    const m = new Map<string, { present: number; late: number; early: number; records: AttendanceRecord[] }>();
    for (const r of db.attendance) {
      if (!studentIds.has(r.studentId)) continue;
      if (batchFilter !== 'all' && r.batchId !== batchFilter) continue;
      const cur = m.get(r.date) || { present: 0, late: 0, early: 0, records: [] };
      if (r.status === 'present' || r.status === 'late') cur.present++;
      if (r.status === 'late') cur.late++;
      if (r.earlyLeave) cur.early++;
      cur.records.push(r);
      m.set(r.date, cur);
    }
    return m;
  }, [db.attendance, studentIds, batchFilter]);

  const prevMonth = () => {
    if (calMonth === 1) {
      setCalYear((y) => y - 1);
      setCalMonth(12);
    } else {
      setCalMonth((m) => m - 1);
    }
  };
  const nextMonth = () => {
    if (calMonth === 12) {
      setCalYear((y) => y + 1);
      setCalMonth(1);
    } else {
      setCalMonth((m) => m + 1);
    }
  };

  // Detailed student list for selected calendar date
  const selectedDayRows = useMemo(() => {
    const recs = dateStatsMap.get(selectedDate)?.records || [];
    const byStudent = new Map<string, AttendanceRecord>();
    for (const r of recs) byStudent.set(r.studentId, r);

    const rows = students.map((st) => ({
      student: st,
      batchName: batchMap.get(st.batchId) || '',
      att: byStudent.get(st.id),
    }));

    switch (dateFilter) {
      case 'present':
        return rows.filter((r) => r.att?.status === 'present' || r.att?.status === 'late');
      case 'late':
        return rows.filter((r) => r.att?.status === 'late');
      case 'early':
        return rows.filter((r) => Boolean(r.att?.earlyLeave));
      case 'absent':
        return rows.filter((r) => !r.att || r.att.status === 'absent' || r.att.status === 'leave');
      default:
        // Show present/late first, then leave/absent
        return rows.sort((a, b) => {
          const ap = a.att?.status === 'present' || a.att?.status === 'late' ? 0 : 1;
          const bp = b.att?.status === 'present' || b.att?.status === 'late' ? 0 : 1;
          return ap - bp || a.student.name.localeCompare(b.student.name);
        });
    }
  }, [dateStatsMap, selectedDate, students, batchMap, dateFilter]);

  return (
    <div className="space-y-4">
      {/* Mode Switch: Live Progress Hub <-> Monthly Calendar */}
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#0B0B0D] border border-[#1F1F26]">
        <button
          type="button"
          onClick={() => {
            haptic(8);
            setHubMode('live');
          }}
          className={`tap py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${
            hubMode === 'live' ? 'nls-grad-bg text-white' : 'text-[#8E8E98]'
          }`}
        >
          <Users className="w-3.5 h-3.5" /> Live Progress
        </button>
        <button
          type="button"
          onClick={() => {
            haptic(8);
            setHubMode('calendar');
          }}
          className={`tap py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${
            hubMode === 'calendar' ? 'nls-grad-bg text-white' : 'text-[#8E8E98]'
          }`}
        >
          <CalendarCheck2 className="w-3.5 h-3.5" /> Attendance Calendar
        </button>
      </div>

      {/* ---- MODE 1: TODAY'S ALL-IN-ONE LIVE PROGRESS HUB ---- */}
      {hubMode === 'live' && (
        <div className="space-y-3">
          {/* KPIs */}
          <div className="grid grid-cols-4 gap-2 text-center">
            <div className="p-2.5 rounded-2xl bg-[#08241A] border border-[#10B981]/35">
              <div className="text-lg font-extrabold text-[#34D399]">{kpis.present}</div>
              <div className="text-[9.5px] text-[#A1A1AA]">Present</div>
            </div>
            <div className="p-2.5 rounded-2xl bg-[#121216] border border-[#1F1F26]">
              <div className="text-lg font-extrabold text-[#38BDF8]">{kpis.checkedOut}</div>
              <div className="text-[9.5px] text-[#8E8E98]">Checked Out</div>
            </div>
            <div className="p-2.5 rounded-2xl bg-[#121216] border border-[#1F1F26]">
              <div className="text-lg font-extrabold text-[#A78BFA]">{kpis.fbDone}</div>
              <div className="text-[9.5px] text-[#8E8E98]">EOD Done</div>
            </div>
            <div className="p-2.5 rounded-2xl bg-[#261B08] border border-[#F59E0B]/35">
              <div className="text-lg font-extrabold text-[#FBBF24]">{kpis.pendingAssign}</div>
              <div className="text-[9.5px] text-[#A1A1AA]">Task Due</div>
            </div>
          </div>

          {/* Filter Pills */}
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {[
              { id: 'all', label: `All (${studentCards.length})` },
              { id: 'present', label: `Present (${kpis.present})` },
              { id: 'late', label: `Late (${studentCards.filter((c) => c.isLate).length})` },
              { id: 'early', label: `Early Leave (${studentCards.filter((c) => c.isEarly).length})` },
              { id: 'no_feedback', label: `No Feedback (${studentCards.filter((c) => !c.fbToday).length})` },
              { id: 'absent_today', label: `Not In (${studentCards.filter((c) => !c.isPresent).length})` },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setLiveFilter(f.id as LiveFilter)}
                className={`tap shrink-0 px-3 py-1.5 rounded-full text-[11px] font-bold border ${
                  liveFilter === f.id
                    ? 'bg-[#1B1A1D] border-[#8B5CF6]/50 text-white'
                    : 'bg-[#0B0B0D] border-[#1F1F26] text-[#8E8E98]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* All-In-One Student Cards */}
          {filteredCards.length === 0 ? (
            <div className="p-8 rounded-3xl bg-[#0B0B0D] border border-[#1F1F26] text-center text-xs text-[#8E8E98]">
              No students match this filter today.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredCards.map((c) => {
                const st = c.student;
                return (
                  <div
                    key={st.id}
                    className="p-3.5 rounded-3xl bg-[#0B0B0D] border border-[#1F1F26] space-y-3"
                  >
                    {/* Top Row: Student + Quick Actions */}
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectStudent(st)}
                        className="text-left min-w-0 flex-1"
                      >
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm font-extrabold text-[#F5F5F7] truncate">{st.name}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold uppercase ${
                              c.isLate
                                ? 'bg-[#2E2009] text-[#FBBF24]'
                                : c.isPresent
                                ? 'bg-[#082B1E] text-[#34D399]'
                                : 'bg-[#2C0F16] text-[#FB7185]'
                            }`}
                          >
                            {c.isLate ? 'Late' : c.isPresent ? 'Present' : c.att?.status || 'Not In'}
                          </span>
                          {c.isEarly && (
                            <span className="px-2 py-0.5 rounded-full text-[9.5px] font-bold uppercase bg-[#3B101A] text-[#FDA4AF]">
                              Early Leave
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#8E8E98] mt-0.5">
                          {st.rollNo} • {c.batchName}
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <a
                          href={`tel:${st.phone}`}
                          className="tap w-8 h-8 rounded-full bg-[#121216] border border-[#242430] flex items-center justify-center text-[#34D399]"
                          title="Call student"
                        >
                          <Phone className="w-3.5 h-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => onOpenChatWith(dmThreadId(admin.id, st.id))}
                          className="tap w-8 h-8 rounded-full bg-[#132234] border border-[#38BDF8]/35 flex items-center justify-center text-[#38BDF8]"
                          title="Message student"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Check-In & Check-Out Photo Proofs + Times */}
                    <div className="grid grid-cols-2 gap-2">
                      <div className="p-2 rounded-2xl bg-[#121216] border border-[#1F1F26] flex items-center gap-2">
                        {c.att?.photoUrl ? (
                          <MediaImg
                            src={c.att.photoUrl}
                            alt="Check-In proof"
                            className="w-11 h-11 rounded-xl object-cover shrink-0 border border-[#2C2C3C]"
                            onClick={() =>
                              setZoomPhoto({
                                url: c.att!.photoUrl!,
                                label: `${st.name} — Check-In (${c.att?.timeIn || ''})`,
                              })
                            }
                          />
                        ) : (
                          <span className="w-11 h-11 rounded-xl bg-[#181820] flex items-center justify-center shrink-0 text-[#6F6F7D]">
                            <Camera className="w-4 h-4" />
                          </span>
                        )}
                        <div className="min-w-0">
                          <div className="text-[10px] text-[#8E8E98] font-semibold">Check-In</div>
                          <div className="text-[11px] font-bold text-[#F5F5F7] truncate">
                            {c.att?.timeIn || 'Pending'}
                          </div>
                          {c.att?.photoUrl && (
                            <div className="text-[9.5px] text-[#34D399]">Tap photo</div>
                          )}
                        </div>
                      </div>

                      <div className="p-2 rounded-2xl bg-[#121216] border border-[#1F1F26] flex items-center gap-2">
                        {c.att?.checkOutPhotoUrl ? (
                          <MediaImg
                            src={c.att.checkOutPhotoUrl}
                            alt="Check-Out proof"
                            className="w-11 h-11 rounded-xl object-cover shrink-0 border border-[#2C2C3C]"
                            onClick={() =>
                              setZoomPhoto({
                                url: c.att!.checkOutPhotoUrl!,
                                label: `${st.name} — Check-Out (${c.att?.timeOut || ''})`,
                              })
                            }
                          />
                        ) : (
                          <span className="w-11 h-11 rounded-xl bg-[#181820] flex items-center justify-center shrink-0 text-[#6F6F7D]">
                            <Clock className="w-4 h-4" />
                          </span>
                        )}
                        <div className="min-w-0">
                          <div className="text-[10px] text-[#8E8E98] font-semibold">Check-Out</div>
                          <div className="text-[11px] font-bold text-[#F5F5F7] truncate">
                            {c.att?.timeOut || 'Not left yet'}
                          </div>
                          {c.att?.checkOutPhotoUrl && (
                            <div className="text-[9.5px] text-[#38BDF8]">Tap photo</div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Late / Early Leave Reason + Parent Number */}
                    {(c.att?.reason || c.att?.earlyLeaveReason) && (
                      <div className="p-2.5 rounded-2xl bg-[#261B08] border border-[#F59E0B]/35 text-[11px] space-y-1">
                        {c.att.reason && (
                          <div className="text-[#FBBF24]">
                            <strong>Note:</strong> {c.att.reason}
                          </div>
                        )}
                        {c.att.earlyLeave && (
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-[#FDA4AF]">
                              <strong>Early Leave:</strong> {c.att.earlyLeaveReason}
                              {c.att.earlyLeaveParentPhone ? ` • Parent: ${c.att.earlyLeaveParentPhone}` : ''}
                            </span>
                            {c.att.earlyLeaveParentPhone && (
                              <a
                                href={`tel:${c.att.earlyLeaveParentPhone}`}
                                className="px-2 py-0.5 rounded-full bg-[#3B101A] border border-[#FB7185]/40 text-[#FDA4AF] text-[10px] font-bold flex items-center gap-1"
                              >
                                <Phone className="w-2.5 h-2.5" /> Call Parent
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Course Progress Bar */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#A1A1AA] flex items-center gap-1">
                          <BookOpen className="w-3 h-3 text-[#38BDF8]" /> Course Syllabus
                        </span>
                        <span className="font-bold text-[#F5F5F7]">
                          {c.doneTopics}/{c.totalTopics} ({c.coursePct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#181820] overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(c.coursePct > 0 ? 4 : 0, c.coursePct)}%`,
                            background: 'linear-gradient(90deg, #38BDF8 0%, #8B5CF6 100%)',
                          }}
                        />
                      </div>
                    </div>

                    {/* All-in-One Status Grid: Duolingo | Assignments | Daily Feedback | Notes */}
                    <div className="grid grid-cols-2 gap-1.5 text-[10.5px]">
                      <div className="p-2 rounded-xl bg-[#121216] border border-[#1F1F26]">
                        <div className="text-[#8E8E98]">🦉 Duolingo</div>
                        <div className={`font-bold mt-0.5 ${c.duoToday ? 'text-[#34D399]' : 'text-[#FBBF24]'}`}>
                          {c.duoToday ? `Done (${c.duoToday.minutes}m)` : 'Pending'} • {c.duoStreak}d
                        </div>
                        <div className="text-[9.5px] text-[#6F6F7D]">{c.duoWeekMins}/90m Mon–Sat</div>
                      </div>

                      <div className="p-2 rounded-xl bg-[#121216] border border-[#1F1F26]">
                        <div className="text-[#8E8E98] flex items-center gap-1">
                          <FileText className="w-2.5 h-2.5" /> Assignments
                        </div>
                        <div className={`font-bold mt-0.5 ${c.pendingTasks.length === 0 ? 'text-[#34D399]' : 'text-[#FBBF24]'}`}>
                          {c.submittedCount}/{c.assignedCount} done
                          {c.pendingTasks.length > 0 ? ` • ${c.pendingTasks.length} pending` : ''}
                        </div>
                        {c.pendingTasks.length > 0 && (
                          <div className="text-[9.5px] text-[#FDA4AF] truncate">
                            Pending: {c.pendingTasks.map((t) => t.title).join(', ')}
                          </div>
                        )}
                      </div>

                      <div className="p-2 rounded-xl bg-[#121216] border border-[#1F1F26]">
                        <div className="text-[#8E8E98] flex items-center gap-1">
                          <CheckCircle2 className="w-2.5 h-2.5" /> Daily Feedback
                        </div>
                        <div className={`font-bold mt-0.5 ${c.fbToday ? 'text-[#34D399]' : 'text-[#FB7185]'}`}>
                          {c.fbToday ? 'Filled Today' : 'Not Filled Yet'}
                        </div>
                        {c.fbToday && (
                          <div className="text-[9.5px] text-[#A1A1AA] truncate">{c.fbToday.learned}</div>
                        )}
                      </div>

                      <div className="p-2 rounded-xl bg-[#121216] border border-[#1F1F26]">
                        <div className="text-[#8E8E98] flex items-center gap-1">
                          <BookMarked className="w-2.5 h-2.5 text-[#D97757]" /> Voice Notes
                        </div>
                        <div className="font-bold mt-0.5 text-[#F5F5F7]">
                          {c.nbStats.noteCount} note{c.nbStats.noteCount === 1 ? '' : 's'} • {c.nbStats.totalWords}w
                        </div>
                        <div className="text-[9.5px] text-[#34D399]">
                          {c.nbStats.avgAccuracy !== null ? `${c.nbStats.avgAccuracy}% English acc` : 'No AI check yet'}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ---- MODE 2: TRAINER MONTHLY ATTENDANCE CALENDAR ---- */}
      {hubMode === 'calendar' && (
        <div className="space-y-4">
          <div className="p-4 rounded-3xl bg-[#0B0B0D] border border-[#1F1F26] space-y-3">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={prevMonth}
                className="tap w-8 h-8 rounded-full bg-[#15151E] flex items-center justify-center"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <h3 className="text-sm font-extrabold">{monthLabel}</h3>
              <button
                type="button"
                onClick={nextMonth}
                className="tap w-8 h-8 rounded-full bg-[#15151E] flex items-center justify-center"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-[#8E8E98]">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d} className="font-semibold">
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: firstWeekday }).map((_, i) => (
                <div key={`pad-${i}`} />
              ))}
              {Array.from({ length: daysInMonth }).map((_, i) => {
                const day = i + 1;
                const iso = `${calYear}-${String(calMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                const stat = dateStatsMap.get(iso);
                const hol = getHolidayInfo(db.holidays, iso, batchFilter === 'all' ? undefined : batchFilter);
                const selected = selectedDate === iso;
                const isToday = iso === today;
                const hasData = Boolean(stat && stat.present > 0);
                const hasWarn = Boolean(stat && (stat.late > 0 || stat.early > 0));
                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => {
                      haptic(8);
                      setSelectedDate(iso);
                    }}
                    className={`tap h-11 rounded-xl flex flex-col items-center justify-center border text-xs font-bold relative ${
                      selected
                        ? 'bg-[#1B1A1D] border-[#8B5CF6] text-white'
                        : hasData
                        ? 'bg-[#08241A] border-[#10B981]/35 text-[#34D399]'
                        : hol.isHoliday
                        ? 'bg-[#1C1230] border-[#8B5CF6]/45 text-[#C4B5FD]'
                        : 'bg-[#121216] border-[#1F1F26] text-[#8E8E98]'
                    } ${isToday && !selected ? 'ring-1 ring-[#38BDF8]' : ''}`}
                  >
                    <span>{day}</span>
                    {hasData ? (
                      <span className={`text-[8.5px] font-bold leading-none mt-0.5 ${hasWarn ? 'text-[#FBBF24]' : 'text-[#34D399]'}`}>
                        {stat!.present}P
                      </span>
                    ) : hol.isHoliday ? (
                      <span className="text-[7.5px] font-bold leading-none mt-0.5 uppercase">
                        {hol.customRecord ? 'HOL' : 'SUN'}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-center gap-3 flex-wrap text-[10px] text-[#8E8E98] pt-1">
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded bg-[#08241A] border border-[#10B981]/50" /> Present (P)
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded bg-[#261B08] border border-[#F59E0B]/50" /> Late/Early
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded bg-[#1C1230] border border-[#8B5CF6]/50" /> Holiday / Sun
              </span>
            </div>
          </div>

          {/* Selected Date Complete Attendance & Proof List */}
          <div className="space-y-2.5">
            {(() => {
              const selHol = getHolidayInfo(db.holidays, selectedDate, batchFilter === 'all' ? undefined : batchFilter);
              if (!selHol.isHoliday) return null;
              return (
                <div className="p-3 rounded-2xl bg-[#1C1230] border border-[#8B5CF6]/45 text-xs text-[#E9D5FF] flex items-center gap-2">
                  <span>🎉</span>
                  <span>
                    <strong>{formatShortDate(selectedDate)} — {selHol.title}</strong>
                  </span>
                </div>
              );
            })()}
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold">
                Attendance on {formatShortDate(selectedDate)}
              </h3>
              <span className="text-[11px] font-bold text-[#34D399]">
                {dateStatsMap.get(selectedDate)?.present || 0} / {students.length} Present
              </span>
            </div>

            <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
              {[
                { id: 'all', label: 'All' },
                { id: 'present', label: 'Present' },
                { id: 'late', label: 'Late' },
                { id: 'early', label: 'Early Leave' },
                { id: 'absent', label: 'Absent / Leave' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setDateFilter(f.id as any)}
                  className={`tap shrink-0 px-3 py-1 rounded-full text-[11px] font-semibold border ${
                    dateFilter === f.id
                      ? 'bg-[#1B1A1D] border-[#8B5CF6]/50 text-white'
                      : 'bg-[#0B0B0D] border-[#1F1F26] text-[#8E8E98]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {selectedDayRows.length === 0 ? (
              <div className="p-6 rounded-2xl bg-[#0B0B0D] border border-[#1F1F26] text-center text-xs text-[#8E8E98]">
                No students in this filter for {formatShortDate(selectedDate)}.
              </div>
            ) : (
              <div className="space-y-2.5">
                {selectedDayRows.map(({ student: st, batchName, att }) => {
                  const isPresent = att?.status === 'present' || att?.status === 'late';
                  return (
                    <div key={st.id} className="p-3 rounded-2xl bg-[#0B0B0D] border border-[#1F1F26] space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-extrabold text-[#F5F5F7]">{st.name}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                                att?.status === 'late'
                                  ? 'bg-[#2E2009] text-[#FBBF24]'
                                  : isPresent
                                  ? 'bg-[#082B1E] text-[#34D399]'
                                  : 'bg-[#2C0F16] text-[#FB7185]'
                              }`}
                            >
                              {att?.status || 'absent'}
                            </span>
                            {att?.earlyLeave && (
                              <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-[#3B101A] text-[#FDA4AF]">
                                Early Leave
                              </span>
                            )}
                          </div>
                          <div className="text-[10.5px] text-[#8E8E98]">
                            {st.rollNo} • {batchName}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onOpenChatWith(dmThreadId(admin.id, st.id))}
                          className="tap px-2.5 py-1 rounded-full bg-[#132234] border border-[#38BDF8]/35 text-[#38BDF8] text-[10px] font-bold flex items-center gap-1 shrink-0"
                        >
                          <MessageCircle className="w-3 h-3" /> Chat
                        </button>
                      </div>

                      {att && (
                        <div className="grid grid-cols-2 gap-2">
                          <div className="p-2 rounded-xl bg-[#121216] border border-[#1F1F26] flex items-center gap-2">
                            {att.photoUrl ? (
                              <MediaImg
                                src={att.photoUrl}
                                alt="Check-In"
                                className="w-10 h-10 rounded-lg object-cover shrink-0 border border-[#2C2C3C]"
                                onClick={() =>
                                  setZoomPhoto({
                                    url: att.photoUrl!,
                                    label: `${st.name} • In ${att.timeIn || ''} (${formatShortDate(selectedDate)})`,
                                  })
                                }
                              />
                            ) : (
                              <Camera className="w-4 h-4 text-[#6F6F7D] shrink-0" />
                            )}
                            <div className="min-w-0 text-[10px]">
                              <div className="text-[#8E8E98]">Check-In</div>
                              <div className="font-bold text-[#F5F5F7] truncate">{att.timeIn || '—'}</div>
                            </div>
                          </div>

                          <div className="p-2 rounded-xl bg-[#121216] border border-[#1F1F26] flex items-center gap-2">
                            {att.checkOutPhotoUrl ? (
                              <MediaImg
                                src={att.checkOutPhotoUrl}
                                alt="Check-Out"
                                className="w-10 h-10 rounded-lg object-cover shrink-0 border border-[#2C2C3C]"
                                onClick={() =>
                                  setZoomPhoto({
                                    url: att.checkOutPhotoUrl!,
                                    label: `${st.name} • Out ${att.timeOut || ''} (${formatShortDate(selectedDate)})`,
                                  })
                                }
                              />
                            ) : (
                              <Clock className="w-4 h-4 text-[#6F6F7D] shrink-0" />
                            )}
                            <div className="min-w-0 text-[10px]">
                              <div className="text-[#8E8E98]">Check-Out</div>
                              <div className="font-bold text-[#F5F5F7] truncate">{att.timeOut || '—'}</div>
                            </div>
                          </div>
                        </div>
                      )}

                      {att?.reason && (
                        <div className="text-[11px] text-[#FBBF24] flex items-start gap-1">
                          <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                          <span>{att.reason}</span>
                        </div>
                      )}

                      {att?.earlyLeave && (
                        <div className="p-2 rounded-xl bg-[#260D14] border border-[#EF4444]/35 flex items-center justify-between gap-2 flex-wrap text-[11px]">
                          <div className="text-[#FDA4AF]">
                            <strong>Left Early:</strong> {att.earlyLeaveReason}
                            {att.earlyLeaveParentPhone && (
                              <div className="text-[10.5px] text-white/90 mt-0.5">
                                Parent Mobile: <strong>{att.earlyLeaveParentPhone}</strong>
                              </div>
                            )}
                          </div>
                          {att.earlyLeaveParentPhone && (
                            <a
                              href={`tel:${att.earlyLeaveParentPhone}`}
                              className="px-2.5 py-1 rounded-full bg-[#EF4444] text-white text-[10px] font-bold flex items-center gap-1"
                            >
                              <Phone className="w-3 h-3" /> Call Parent
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Fullscreen Photo Proof Lightbox */}
      {zoomPhoto && (
        <div
          className="fixed inset-0 z-[80] bg-black/95 flex flex-col items-center justify-center p-4"
          onClick={() => setZoomPhoto(null)}
        >
          <div className="w-full max-w-[440px] flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-white truncate">{zoomPhoto.label}</span>
            <button
              type="button"
              onClick={() => setZoomPhoto(null)}
              className="w-9 h-9 rounded-full bg-[#16161E] text-white flex items-center justify-center shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <MediaImg
            src={zoomPhoto.url}
            alt={zoomPhoto.label}
            className="max-w-full max-h-[82vh] rounded-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
}
