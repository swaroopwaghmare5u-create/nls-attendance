import React, { useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Megaphone,
  MessageSquareText,
  Check,
  X,
  BookOpen,
  BookOpenCheck,
  Flame,
  TrendingUp,
  ChevronRight,
  BookMarked,
  Maximize2,
} from 'lucide-react';
import {
  Assignment,
  AttendanceRecord,
  Batch,
  DailyFeedback,
  DuolingoLog,
  HolidayRecord,
  Notice,
  ScheduledEvent,
  Submission,
  SyllabusModule,
  SyllabusProgressItem,
  User,
} from '../types';
import { daysFromTodayLabel, getHolidayInfo } from '../lib/attendanceRules';
import { formatShortDate, formatShortTime, haptic, isDueToday, todayISO } from '../lib/utils';
import { MediaImg } from './MediaImg';
import { AssignmentViewerModal } from './AssignmentViewerModal';

export function StudentHome({
  user,
  batch,
  users,
  assignments,
  submissions,
  attendance,
  feedback,
  notices,
  syllabus,
  syllabusProgress,
  duolingoLogs,
  holidays = [],
  scheduledEvents = [],
  darkMode = false,
  onOpenCameraCheckIn,
  onOpenCameraCheckOut,
  onOpenSubmitFor,
  onMarkReadUnderstood,
  onOpenFeedback,
  onGoAttendance,
  onGoCourse,
  onOpenDuolingo,
  onOpenSkills,
  onOpenNotebook,
}: {
  user: User;
  batch?: Batch;
  users: User[];
  assignments: Assignment[];
  submissions: Submission[];
  attendance: AttendanceRecord[];
  feedback: DailyFeedback[];
  notices: Notice[];
  syllabus: SyllabusModule[];
  syllabusProgress: SyllabusProgressItem[];
  duolingoLogs: DuolingoLog[];
  holidays?: HolidayRecord[];
  scheduledEvents?: ScheduledEvent[];
  darkMode?: boolean;
  onOpenCameraCheckIn: () => void;
  onOpenCameraCheckOut: () => void;
  onOpenSubmitFor: (assignmentId: string) => void;
  onMarkReadUnderstood?: (assignment: Assignment, understood: boolean) => void;
  onOpenFeedback: () => void;
  onGoAttendance: () => void;
  onGoCourse: (subTab?: 'syllabus' | 'timetable' | 'pattern') => void;
  onOpenDuolingo: () => void;
  onOpenSkills: () => void;
  onOpenNotebook: () => void;
}) {
  const [showNoticeModal, setShowNoticeModal] = useState(false);
  const [viewingAssignment, setViewingAssignment] = useState<Assignment | null>(null);

  const today = todayISO();
  const todayHoliday = getHolidayInfo(holidays, today, user.batchId);
  const upcomingEvents = scheduledEvents
    .filter((ev) => ev.date >= today && (ev.batchIds.includes(user.batchId) || ev.batchIds.includes('all')))
    .sort((a, b) => `${a.date} ${a.time || ''}`.localeCompare(`${b.date} ${b.time || ''}`))
    .slice(0, 6);
  const todayAtt = attendance.find((a) => a.studentId === user.id && a.date === today);
  const hasCheckIn = Boolean(todayAtt && (todayAtt.status === 'present' || todayAtt.status === 'late'));
  const hasCheckOut = Boolean(todayAtt?.timeOut);
  const hasFeedback = feedback.some((f) => f.studentId === user.id && f.date === today);

  const myDuoLogs = duolingoLogs.filter((l) => l.studentId === user.id).sort((a, b) => b.date.localeCompare(a.date));
  const duoToday = myDuoLogs.find((l) => l.date === today);
  const duoStreak = myDuoLogs[0]?.streakDays || 0;

  const stream = batch?.stream === 'Logistics' ? 'Logistics' : 'ITES';
  const myMods = syllabus.filter((m) => m.stream === stream);
  const totalTopics = myMods.reduce((s, m) => s + m.subModules.length, 0);
  const doneTopics = syllabusProgress.filter((p) => p.studentId === user.id && p.completed).length;

  const batchAssignments = assignments
    .filter((a) => a.batchIds.includes(user.batchId) || a.batchIds.includes('all'))
    .sort((a, b) => {
      const aToday = isDueToday(a.dueDate) ? 1 : 0;
      const bToday = isDueToday(b.dueDate) ? 1 : 0;
      if (aToday !== bToday) return bToday - aToday;
      return b.createdAt.localeCompare(a.createdAt);
    });

  const pendingAssignments = batchAssignments.filter(
    (a) => !submissions.some((s) => s.assignmentId === a.id && s.studentId === user.id && s.status !== 'retry')
  );
  const hasTodayWorkDone = pendingAssignments.filter((a) => isDueToday(a.dueDate)).length === 0;
  const doneSteps = [hasCheckIn, hasTodayWorkDone, hasFeedback].filter(Boolean).length;

  const batchNotices = notices
    .filter((n) => n.batchIds.includes(user.batchId) || n.batchIds.includes('all'))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const firstName = user.name.trim().split(/\s+/)[0] || 'Student';

  return (
    <div className="px-4 pt-4 pb-28 space-y-5 nls-fade-in">
      {/* Editorial Greeting */}
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#D97757] nls-pulse" />
          <span className="mono-label text-[11px] font-semibold text-[#6D6B72]">
            {batch?.name || 'Active Batch'}
          </span>
        </div>
        <h1 className="text-[28px] leading-[1.05] tracking-[-0.045em] font-bold text-[#1B1A1D]">
          Hi, {firstName}
          <span className="text-[#A3A1AA] font-semibold"> — ready for today?</span>
        </h1>
      </div>

      {/* Holiday Banner (Sundays & Trainer-Marked Holidays) */}
      {todayHoliday.isHoliday && (
        <div className="ultra-card p-4 border border-[#8B5CF6]/40 bg-[#FFF4EF] flex items-center gap-3">
          <span className="w-10 h-10 rounded-2xl bg-[#1B1A1D] text-white flex items-center justify-center text-lg shrink-0">
            🎉
          </span>
          <div className="min-w-0">
            <div className="text-[14px] font-bold text-[#1B1A1D]">Holiday Today — {todayHoliday.title}</div>
            <div className="text-[11.5px] text-[#6D6B72]">No attendance required today. Rest well or practice Duolingo!</div>
          </div>
        </div>
      )}

      {/* Elevated 3-Step Daily Checklist Card (nolimitai.app/ultra/ signature card) */}
      <section className="ultra-elevated p-5 space-y-4">
        {/* 3-Segment Progress Bar */}
        <div className="grid grid-cols-3 gap-1.5">
          {[hasCheckIn, hasTodayWorkDone, hasFeedback].map((done, i) => (
            <div key={i} className="h-[5px] rounded-full bg-[#EDEDF0] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: done ? '100%' : i === doneSteps ? '55%' : '0%',
                  background: done
                    ? '#1B8A4B'
                    : 'linear-gradient(90deg, #D97757 0%, #F0A27F 100%)',
                }}
              />
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between">
          <span className="mono-label text-[10.5px] font-semibold text-[#6D6B72]">
            Today's Checklist
          </span>
          <span className="mono-label text-[10.5px] font-semibold text-[#A3A1AA]">
            {doneSteps} of 3 done
          </span>
        </div>

        <div className="space-y-2">
          {/* Step 1: Attendance */}
          <button
            type="button"
            onClick={() => {
              haptic(10);
              if (!hasCheckIn) onOpenCameraCheckIn();
              else if (!hasCheckOut) onOpenCameraCheckOut();
              else onGoAttendance();
            }}
            className="tap w-full flex items-center justify-between p-3.5 rounded-[18px] bg-[#F4F4F6] text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`w-9 h-9 rounded-[12px] flex items-center justify-center shrink-0 ${
                  hasCheckIn ? 'bg-[#1B8A4B] text-white' : 'bg-white text-[#1B1A1D] shadow-sm'
                }`}
              >
                {hasCheckIn ? <Check className="w-4 h-4" strokeWidth={3} /> : <Camera className="w-4 h-4" />}
              </span>
              <div className="min-w-0">
                <div className="text-[14px] font-semibold tracking-[-0.02em] text-[#1B1A1D]">
                  {hasCheckOut ? 'Attendance complete' : hasCheckIn ? 'Check-out when leaving' : 'Mark attendance'}
                </div>
                <div className="text-[11.5px] text-[#6D6B72]">
                  {hasCheckOut
                    ? `In ${todayAtt?.timeIn} • Out ${todayAtt?.timeOut}`
                    : hasCheckIn
                    ? `Checked in at ${todayAtt?.timeIn}`
                    : 'Live photo check-in'}
                </div>
              </div>
            </div>
            <span
              className={`shrink-0 px-2.5 py-1 rounded-full text-[10.5px] font-semibold ${
                hasCheckIn ? 'bg-[#F0F8F3] text-[#1B8A4B]' : 'bg-white text-[#1B1A1D] shadow-sm'
              }`}
            >
              {hasCheckOut ? 'Done' : hasCheckIn ? 'Out' : 'Start'}
            </span>
          </button>

          {/* Step 2: Today's Work */}
          <button
            type="button"
            onClick={() => {
              haptic(10);
              if (pendingAssignments[0]) onOpenSubmitFor(pendingAssignments[0].id);
            }}
            className="tap w-full flex items-center justify-between p-3.5 rounded-[18px] bg-[#F4F4F6] text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`w-9 h-9 rounded-[12px] flex items-center justify-center shrink-0 ${
                  hasTodayWorkDone ? 'bg-[#1B8A4B] text-white' : 'bg-white text-[#1B1A1D] shadow-sm'
                }`}
              >
                {hasTodayWorkDone ? <Check className="w-4 h-4" strokeWidth={3} /> : <FileText className="w-4 h-4" />}
              </span>
              <div className="min-w-0">
                <div className="text-[14px] font-semibold tracking-[-0.02em] text-[#1B1A1D]">
                  Today's assignment
                </div>
                <div className="text-[11.5px] text-[#6D6B72]">
                  {pendingAssignments.length === 0
                    ? 'All tasks submitted'
                    : `${pendingAssignments.length} pending task${pendingAssignments.length > 1 ? 's' : ''}`}
                </div>
              </div>
            </div>
            <span
              className={`shrink-0 px-2.5 py-1 rounded-full text-[10.5px] font-semibold ${
                hasTodayWorkDone ? 'bg-[#F0F8F3] text-[#1B8A4B]' : 'bg-white text-[#1B1A1D] shadow-sm'
              }`}
            >
              {hasTodayWorkDone ? 'Done' : `${pendingAssignments.length}`}
            </span>
          </button>

          {/* Step 3: EOD Feedback */}
          <button
            type="button"
            onClick={() => {
              haptic(10);
              onOpenFeedback();
            }}
            className="tap w-full flex items-center justify-between p-3.5 rounded-[18px] bg-[#F4F4F6] text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`w-9 h-9 rounded-[12px] flex items-center justify-center shrink-0 ${
                  hasFeedback ? 'bg-[#1B8A4B] text-white' : 'bg-white text-[#1B1A1D] shadow-sm'
                }`}
              >
                {hasFeedback ? <Check className="w-4 h-4" strokeWidth={3} /> : <MessageSquareText className="w-4 h-4" />}
              </span>
              <div className="min-w-0">
                <div className="text-[14px] font-semibold tracking-[-0.02em] text-[#1B1A1D]">
                  Daily feedback form
                </div>
                <div className="text-[11.5px] text-[#6D6B72]">
                  {hasFeedback ? 'Submitted for today' : 'Fill before leaving home'}
                </div>
              </div>
            </div>
            <span
              className={`shrink-0 px-2.5 py-1 rounded-full text-[10.5px] font-semibold ${
                hasFeedback ? 'bg-[#F0F8F3] text-[#1B8A4B]' : 'bg-[#FFF6F1] text-[#B4441C]'
              }`}
            >
              {hasFeedback ? 'Done' : 'Fill'}
            </span>
          </button>
        </div>
      </section>

      {/* Clean Quick Access Grid */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => onGoCourse('syllabus')}
          className="tap ultra-card p-4 text-left flex flex-col justify-between min-h-[104px]"
        >
          <span className="w-9 h-9 rounded-[12px] bg-white shadow-sm flex items-center justify-center">
            <BookOpen className="w-4 h-4 text-[#1B1A1D]" />
          </span>
          <div>
            <div className="text-[15px] font-bold tracking-[-0.025em] text-[#1B1A1D]">Syllabus</div>
            <div className="mono-label text-[10px] text-[#6D6B72] mt-0.5">
              {doneTopics}/{totalTopics} done
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenDuolingo}
          className="tap ultra-card p-4 text-left flex flex-col justify-between min-h-[104px]"
        >
          <span className="w-9 h-9 rounded-[12px] bg-white shadow-sm flex items-center justify-center">
            <Flame className="w-4 h-4 text-[#D97757]" />
          </span>
          <div>
            <div className="text-[15px] font-bold tracking-[-0.025em] text-[#1B1A1D]">Duolingo</div>
            <div className="mono-label text-[10px] text-[#6D6B72] mt-0.5">
              {duoToday ? `${duoToday.minutes}m • ${duoStreak}d` : `${duoStreak}d streak`}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenSkills}
          className="tap ultra-card p-4 text-left flex flex-col justify-between min-h-[96px]"
        >
          <span className="w-9 h-9 rounded-[12px] bg-white shadow-sm flex items-center justify-center">
            <TrendingUp className="w-4 h-4 text-[#1B8A4B]" />
          </span>
          <div>
            <div className="text-[15px] font-bold tracking-[-0.025em] text-[#1B1A1D]">Skills</div>
            <div className="mono-label text-[10px] text-[#6D6B72] mt-0.5">Day 1 → Now</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setShowNoticeModal(true)}
          className="tap ultra-card p-4 text-left flex flex-col justify-between min-h-[96px]"
        >
          <span className="w-9 h-9 rounded-[12px] bg-white shadow-sm flex items-center justify-center">
            <Megaphone className="w-4 h-4 text-[#B4441C]" />
          </span>
          <div>
            <div className="text-[15px] font-bold tracking-[-0.025em] text-[#1B1A1D]">Notices</div>
            <div className="mono-label text-[10px] text-[#6D6B72] mt-0.5">
              {batchNotices.length} updates
            </div>
          </div>
        </button>

        {/* Full-Width Voice Notebook Card */}
        <button
          type="button"
          onClick={onOpenNotebook}
          className="tap ultra-card col-span-2 p-4 text-left flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-[12px] bg-[#D97757] text-white shadow-sm flex items-center justify-center shrink-0">
              <BookMarked className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <div className="text-[15px] font-bold tracking-[-0.025em] text-[#1B1A1D]">Voice Notebook</div>
              <div className="text-[11.5px] text-[#6D6B72] truncate">
                Talk freely, then check exact grammar mistakes
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#6D6B72] shrink-0" />
        </button>
      </div>

      {/* Upcoming Scheduled Tests, Events & Future Assignments */}
      {upcomingEvents.length > 0 && (
        <section className="space-y-2.5 pt-1">
          <div className="flex items-baseline justify-between px-0.5">
            <h2 className="text-[18px] font-bold tracking-[-0.03em] text-[#1B1A1D]">Upcoming Schedule</h2>
            <span className="text-[11px] text-[#6D6B72]">{upcomingEvents.length} planned</span>
          </div>
          <div className="space-y-2">
            {upcomingEvents.map((ev) => {
              const badgeCls =
                ev.kind === 'test'
                  ? 'bg-[#FFF6F1] text-[#B4441C]'
                  : ev.kind === 'event'
                  ? 'bg-[#F0F8F3] text-[#1B8A4B]'
                  : 'bg-white text-[#1B1A1D] shadow-sm';
              return (
                <div key={ev.id} className="ultra-card p-3.5 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold uppercase ${badgeCls}`}>
                        {ev.kind}
                      </span>
                      <span className="mono-label text-[10px] text-[#6D6B72]">
                        {formatShortDate(ev.date)}
                        {ev.time ? ` • ${ev.time}` : ''}
                      </span>
                    </div>
                    <div className="text-[14px] font-bold text-[#1B1A1D] truncate">{ev.title}</div>
                    {ev.description && (
                      <div className="text-[11.5px] text-[#6D6B72] line-clamp-2">{ev.description}</div>
                    )}
                  </div>
                  <span className="shrink-0 px-2.5 py-1 rounded-full bg-white text-[10px] font-bold text-[#1B1A1D] shadow-sm">
                    {daysFromTodayLabel(ev.date, today)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Assignments Feed */}
      <section className="space-y-3 pt-1">
        <div className="flex items-baseline justify-between px-0.5">
          <h2 className="text-[20px] font-bold tracking-[-0.035em] text-[#1B1A1D]">Assignments</h2>
          <span className="text-xs text-[#6D6B72]">{batch?.name || 'All'}</span>
        </div>

        {batchAssignments.length === 0 ? (
          <div className="ultra-card p-8 text-center space-y-1.5">
            <CheckCircle2 className="w-8 h-8 text-[#1B8A4B] mx-auto" />
            <div className="text-sm font-semibold text-[#1B1A1D]">You're all caught up</div>
            <p className="text-xs text-[#6D6B72]">New assignments from your trainer appear here.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {batchAssignments.map((a) => {
              const trainer = users.find((u) => u.id === a.createdBy);
              const sub = submissions.find((s) => s.assignmentId === a.id && s.studentId === user.id);
              const dueToday = isDueToday(a.dueDate);
              const isReadMode = a.completionMode === 'read_understand';
              const isRead = Boolean(sub?.readCompletedAt || (isReadMode && sub?.status === 'checked'));
              const isUnderstood = Boolean(sub?.understood);

              return (
                <article
                  key={a.id}
                  onClick={() => {
                    haptic(8);
                    setViewingAssignment(a);
                  }}
                  className="ultra-card p-4 space-y-3 cursor-pointer active:scale-[0.99] transition-transform"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="mono-label text-[10px] text-[#6D6B72]">
                          {trainer?.name || 'Trainer'} • {dueToday ? 'Due Today' : formatShortDate(a.dueDate)}
                        </span>
                        {isReadMode && (
                          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-[#EAF6FD] text-[#0369A1]">
                            <BookOpenCheck className="w-2.5 h-2.5" /> Read & Understand
                          </span>
                        )}
                      </div>
                      <h3 className="text-[16px] font-bold tracking-[-0.025em] text-[#1B1A1D] mt-1 leading-snug">
                        {a.title}
                      </h3>
                    </div>
                    {sub ? (
                      <span
                        className={`shrink-0 px-2.5 py-1 rounded-full text-[10px] font-semibold ${
                          isUnderstood || sub.status === 'checked'
                            ? 'bg-[#F0F8F3] text-[#1B8A4B]'
                            : sub.status === 'retry'
                            ? 'bg-[#FFF6F1] text-[#B4441C]'
                            : 'bg-white text-[#6D6B72]'
                        }`}
                      >
                        {isUnderstood
                          ? 'Understood ✓'
                          : isRead
                          ? 'Read ✓'
                          : sub.status === 'checked'
                          ? 'Checked'
                          : sub.status === 'retry'
                          ? 'Retry'
                          : 'Sent'}
                      </span>
                    ) : (
                      <Maximize2 className="w-3.5 h-3.5 text-[#A3A1AA] shrink-0 mt-1" />
                    )}
                  </div>

                  <p className="text-[13.5px] text-[#6D6B72] leading-relaxed line-clamp-3">{a.description}</p>

                  {a.fileUrl && (
                    <div className="flex flex-wrap gap-2">
                      {a.type === 'link' && (
                        <a
                          href={a.fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="tap inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white text-xs font-semibold text-[#1B1A1D] shadow-sm"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Open Link
                        </a>
                      )}
                      {a.type === 'pdf' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            haptic(10);
                            setViewingAssignment(a);
                          }}
                          className="tap inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white text-xs font-semibold text-[#1B1A1D] shadow-sm"
                        >
                          <FileText className="w-3.5 h-3.5 text-[#D97757]" />
                          Open Fullscreen PDF
                        </button>
                      )}
                      {a.type === 'image' && (
                        <MediaImg
                          src={a.fileUrl}
                          alt={a.title}
                          className="w-full max-h-52 object-cover rounded-2xl"
                          onClick={(e) => {
                            e.stopPropagation();
                            setViewingAssignment(a);
                          }}
                        />
                      )}
                    </div>
                  )}

                  {sub?.trainerNote && (
                    <div className="p-3 rounded-2xl bg-white text-xs text-[#1B1A1D]">
                      <strong>Trainer note:</strong> {sub.trainerNote}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="flex items-center gap-1 text-[11px] text-[#6D6B72]">
                      <Clock className="w-3.5 h-3.5" />
                      {formatShortTime(a.dueDate)}
                    </span>

                    {isReadMode ? (
                      <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => {
                            haptic(10);
                            onMarkReadUnderstood?.(a, false);
                          }}
                          className={`tap px-3 h-9 rounded-[12px] text-[11px] font-bold flex items-center gap-1 ${
                            isRead
                              ? 'bg-[#EAF6FD] text-[#0369A1]'
                              : 'bg-white text-[#1B1A1D] shadow-sm'
                          }`}
                        >
                          {isRead ? 'Read ✓' : 'Mark Read'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            haptic(14);
                            onMarkReadUnderstood?.(a, true);
                          }}
                          className={`tap px-3 h-9 rounded-[12px] text-[11px] font-bold flex items-center gap-1 ${
                            isUnderstood
                              ? 'bg-[#15803D] text-white'
                              : 'bg-[#1B1A1D] text-white'
                          }`}
                        >
                          {isUnderstood ? 'Understood ✓' : 'Understood'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          haptic(12);
                          onOpenSubmitFor(a.id);
                        }}
                        className={`tap px-4 h-10 rounded-[14px] text-xs font-semibold flex items-center gap-1 ${
                          sub && sub.status !== 'retry'
                            ? 'bg-white text-[#1B1A1D] shadow-sm'
                            : 'bg-[#1B1A1D] text-white'
                        }`}
                      >
                        {sub?.status === 'retry' ? 'Retry' : sub ? 'Open' : 'Submit'}
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Notice Board Modal */}
      {showNoticeModal && (
        <div className="fixed inset-0 z-[70] bg-black/40 flex items-end sm:items-center justify-center p-3 nls-fade-in">
          <div className="w-full max-w-[440px] max-h-[80vh] overflow-y-auto bg-white rounded-[28px] p-5 shadow-2xl space-y-3 nls-slide-up">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold tracking-[-0.03em] text-[#1B1A1D]">Notices</h3>
              <button
                type="button"
                onClick={() => setShowNoticeModal(false)}
                className="tap w-9 h-9 rounded-full bg-[#F4F4F6] flex items-center justify-center text-[#1B1A1D]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2.5">
              {batchNotices.length === 0 ? (
                <p className="text-xs text-[#6D6B72] py-6 text-center">No notices right now.</p>
              ) : (
                batchNotices.map((n) => (
                  <div key={n.id} className="p-4 rounded-2xl bg-[#F4F4F6]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#1B1A1D]">{n.title}</span>
                      <span className="mono-label text-[10px] text-[#6D6B72]">{formatShortDate(n.createdAt)}</span>
                    </div>
                    <p className="text-xs text-[#6D6B72] mt-1.5 leading-relaxed">{n.body}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Assignment & PDF Viewer */}
      {viewingAssignment && (
        <AssignmentViewerModal
          assignment={viewingAssignment}
          mode="student"
          darkMode={darkMode}
          trainerName={users.find((u) => u.id === viewingAssignment.createdBy)?.name || 'Trainer'}
          batches={batch ? [batch] : []}
          studentSubmission={submissions.find((s) => s.assignmentId === viewingAssignment.id && s.studentId === user.id)}
          onMarkReadUnderstood={(asg, understood) => onMarkReadUnderstood?.(asg, understood)}
          onOpenSubmitFor={onOpenSubmitFor}
          onClose={() => setViewingAssignment(null)}
        />
      )}
    </div>
  );
}
