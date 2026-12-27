import React, { useState } from 'react';
import {
  Users,
  Plus,
  ClipboardList,
  CheckCircle2,
  AlertTriangle,
  MessageCircle,
  Settings,
  Megaphone,
  RefreshCw,
  FileBadge2,
  X,
  TrendingUp,
  LogOut,
  Sparkles,
  Download,
  BookOpen,
  HardDrive,
  CalendarCheck2,
  Phone,
  Trash2,
  CalendarDays,
  BookOpenCheck,
  Maximize2,
  Send,
  ShieldCheck,
  RotateCcw,
} from 'lucide-react';
import {
  AppDatabase,
  Assignment,
  AssignmentCompletionMode,
  AssignmentType,
  AttendanceRecord,
  Batch,
  HolidayRecord,
  Notice,
  RemoteAppConfig,
  ScheduledEvent,
  StreamType,
  Submission,
  SubmissionStatus,
  User,
} from '../types';
import { compressImage, formatShortDate, formatShortTime, haptic, todayISO, uid } from '../lib/utils';
import { defaultSkillsForStream } from '../lib/seed';
import { computeNotebookStats } from '../lib/notebookSkills';
import { saveMediaBlob } from '../lib/db';
import { downloadCsvFile, getActiveKeyCount } from '../lib/aiScanner';
import {
  createBackupSnapshot,
  downloadJsonBackup,
  getRuntimeMetrics,
  listBackups,
} from '../lib/runtime';
import { flushOfflineSyncQueue } from '../lib/gdriveSync';
import { generateSalt, hashPin, safeUrl, sanitizePhone, sanitizeText } from '../lib/security';
import { MediaImg } from './MediaImg';
import { CvModal } from './CvModal';
import { AttendanceScannerModal } from './AttendanceScannerModal';
import { TrainerLiveHub } from './TrainerLiveHub';
import { AssignmentViewerModal } from './AssignmentViewerModal';

type AdminSection = 'overview' | 'live' | 'students' | 'assignments' | 'submissions' | 'settings';

export function AdminDashboard({
  admin,
  db,
  driveStatus,
  driveUrl,
  darkMode = false,
  requestedSection,
  onUpdateDb,
  onDeleteAssignment,
  onDeleteHoliday,
  onDeleteScheduledEvent,
  onOpenChatWith,
  onSyncGoogleSheet,
  onConnectDrive,
  onDisconnectDrive,
  onLogout,
}: {
  admin: User;
  db: AppDatabase;
  driveStatus: 'local' | 'live';
  driveUrl: string;
  darkMode?: boolean;
  requestedSection?: { section: AdminSection; nonce: number };
  onUpdateDb: (updater: (prev: AppDatabase) => AppDatabase) => void;
  onDeleteAssignment: (id: string) => void;
  onDeleteHoliday: (id: string) => void;
  onDeleteScheduledEvent: (id: string) => void;
  onOpenChatWith: (threadId: string) => void;
  onSyncGoogleSheet: () => Promise<number>;
  onConnectDrive: (url: string) => Promise<{ ok: boolean; message: string }>;
  onDisconnectDrive: () => void;
  onLogout: () => void;
}) {
  const [section, setSection] = useState<AdminSection>('overview');
  const [batchFilter, setBatchFilter] = useState<string>('all');
  const [toast, setToast] = useState('');

  React.useEffect(() => {
    if (requestedSection?.section) setSection(requestedSection.section);
  }, [requestedSection?.nonce, requestedSection?.section]);

  // Modals
  const [showAddBatch, setShowAddBatch] = useState(false);
  const [newBatchName, setNewBatchName] = useState('');
  const [newBatchStream, setNewBatchStream] = useState<StreamType>('ITES');

  const [showAddStudent, setShowAddStudent] = useState(false);
  const [stForm, setStForm] = useState({
    id: '',
    name: '',
    rollNo: '',
    batchId: db.batches[0]?.id || '',
    phone: '',
    pin: '1234',
    area: 'Vasind, Thane',
    startDate: todayISO(),
  });

  const [showAddAssignment, setShowAddAssignment] = useState(false);
  const [viewingAssignment, setViewingAssignment] = useState<Assignment | null>(null);
  const [asForm, setAsForm] = useState({
    title: '',
    description: '',
    type: 'text' as AssignmentType,
    completionMode: 'submit' as AssignmentCompletionMode,
    fileUrl: '',
    dueDate: `${todayISO()}T18:00`,
    batchIds: [] as string[],
  });

  const [showBroadcast, setShowBroadcast] = useState(false);
  const [bcTitle, setBcTitle] = useState('');
  const [bcBody, setBcBody] = useState('');
  const [bcBatchId, setBcBatchId] = useState('all');

  const [selectedStudent, setSelectedStudent] = useState<User | null>(null);
  const [cvStudent, setCvStudent] = useState<User | null>(null);
  const [showScanner, setShowScanner] = useState(false);
  const [confirmDelAssignId, setConfirmDelAssignId] = useState<string | null>(null);

  // Holiday management (Admin/Trainer)
  const [showHolidayModal, setShowHolidayModal] = useState(false);
  const [holDate, setHolDate] = useState(todayISO());
  const [holTitle, setHolTitle] = useState('Holiday');

  // Schedule future Assignment / Test / Event
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [evForm, setEvForm] = useState({
    kind: 'test' as 'assignment' | 'test' | 'event',
    title: '',
    description: '',
    date: todayISO(),
    time: '10:30',
    batchIds: [] as string[],
  });

  // Submission review state
  const [reviewingSub, setReviewingSub] = useState<Submission | null>(null);
  const [revNote, setRevNote] = useState('');
  const [revBoost, setRevBoost] = useState(5);
  const [revSkillId, setRevSkillId] = useState('');

  // Settings form
  const [gFormUrl, setGFormUrl] = useState(db.settings.googleFormUrl);
  const [gSheetUrl, setGSheetUrl] = useState(db.settings.googleSheetJsonUrl);
  const [geminiKey, setGeminiKey] = useState(db.settings.geminiApiKey || '');
  const [announcementBanner, setAnnouncementBanner] = useState(db.settings.announcementBanner || '');
  const [latestAppVersion, setLatestAppVersion] = useState(db.settings.latestAppVersion || '');
  const [updateUrl, setUpdateUrl] = useState(db.settings.updateUrl || '');
  const [gdInput, setGdInput] = useState(driveUrl);
  const [gdBusy, setGdBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const today = todayISO();
  const students = db.users.filter(
    (u) => u.role === 'student' && (batchFilter === 'all' || u.batchId === batchFilter)
  );
  const missingFeedbackStudents = students.filter(
    (s) => !db.dailyFeedback.some((f) => f.studentId === s.id && f.date === today)
  );
  const filteredSubs = db.submissions.filter((sub) => {
    const st = db.users.find((u) => u.id === sub.studentId);
    return batchFilter === 'all' || st?.batchId === batchFilter;
  });
  const pendingSubs = filteredSubs.filter((s) => s.status === 'pending');

  const createBatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBatchName.trim()) return;
    const b: Batch = {
      id: uid('b'),
      name: newBatchName.trim(),
      stream: newBatchStream,
      trainerId: admin.id,
      active: true,
      createdAt: today,
    };
    onUpdateDb((prev) => ({ ...prev, batches: [...prev.batches, b] }));
    setBatchFilter(b.id);
    setNewBatchName('');
    setShowAddBatch(false);
    flash(`Batch "${b.name}" created!`);
  };

  const saveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = sanitizeText(stForm.name, 80);
    const cleanPhone = sanitizePhone(stForm.phone);
    if (!cleanName || !cleanPhone) return;
    const isEdit = Boolean(stForm.id);
    const id = isEdit ? stForm.id : uid('u');
    const batch = db.batches.find((b) => b.id === stForm.batchId);
    const cleanPin = stForm.pin.replace(/\D/g, '').slice(0, 4) || '1234';
    const salt = generateSalt();
    const pinHash = await hashPin(cleanPin, salt);
    const userObj: User = {
      id,
      role: 'student',
      name: cleanName,
      rollNo: sanitizeText(stForm.rollNo, 32) || `NLS-${Date.now().toString().slice(-4)}`,
      phone: cleanPhone,
      pin: cleanPin,
      pinHash,
      pinSalt: salt,
      batchId: stForm.batchId || db.batches[0]?.id,
      area: sanitizeText(stForm.area, 80),
      startDate: stForm.startDate || today,
    };

    onUpdateDb((prev) => ({
      ...prev,
      users: isEdit ? prev.users.map((u) => (u.id === id ? userObj : u)) : [...prev.users, userObj],
      skills: isEdit
        ? prev.skills
        : [...prev.skills, ...defaultSkillsForStream(id, batch?.stream || 'ITES', userObj.startDate)],
    }));
    setShowAddStudent(false);
    flash(isEdit ? 'Student updated!' : `${userObj.name} added to ${batch?.name || 'batch'}!`);
  };

  const handleAssignmentImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const comp = await compressImage(file, 1080, 180);
    const ref = await saveMediaBlob(`as_${uid('img')}`, comp.dataUrl);
    setAsForm((prev) => ({ ...prev, type: 'image', fileUrl: ref }));
    flash(`Image compressed (${comp.sizeKB} KB)`);
  };

  const createAssignment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!asForm.title.trim()) return;
    const targetBatches =
      asForm.batchIds.length > 0
        ? asForm.batchIds
        : batchFilter === 'all'
        ? db.batches.map((b) => b.id)
        : [batchFilter];
    const asg: Assignment = {
      id: uid('a'),
      batchIds: targetBatches,
      title: sanitizeText(asForm.title, 140),
      description: sanitizeText(asForm.description, 2000),
      type: asForm.type,
      completionMode: asForm.completionMode,
      fileUrl: safeUrl(asForm.fileUrl) || undefined,
      dueDate: asForm.dueDate,
      createdBy: admin.id,
      createdAt: new Date().toISOString(),
    };
    onUpdateDb((prev) => ({ ...prev, assignments: [asg, ...prev.assignments] }));
    setShowAddAssignment(false);
    setAsForm({ title: '', description: '', type: 'text', completionMode: 'submit', fileUrl: '', dueDate: `${today}T18:00`, batchIds: [] });
    flash(asg.completionMode === 'read_understand' ? 'Read & Understand task posted!' : 'Assignment posted!');
  };

  const sendBroadcast = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bcBody.trim()) return;
    const targets = bcBatchId === 'all' ? db.batches.map((b) => b.id) : [bcBatchId];
    const notice: Notice = {
      id: uid('n'),
      batchIds: targets,
      title: bcTitle.trim() || 'Trainer Announcement',
      body: bcBody.trim(),
      createdBy: admin.id,
      createdAt: new Date().toISOString(),
      pinned: true,
    };
    const chatMsgs = targets.map((bid) => ({
      id: uid('m'),
      threadId: `batch:${bid}`,
      senderId: admin.id,
      receiverId: 'batch',
      batchId: bid,
      text: `${notice.title}: ${notice.body}`,
      read: false,
      timestamp: new Date().toISOString(),
    }));
    onUpdateDb((prev) => ({
      ...prev,
      notices: [notice, ...prev.notices],
      messages: [...prev.messages, ...chatMsgs],
    }));
    setBcTitle('');
    setBcBody('');
    setShowBroadcast(false);
    flash('Announcement sent to Notice Board & Batch Chat!');
  };

  const submitReview = (status: SubmissionStatus) => {
    if (!reviewingSub) return;
    const boost = status === 'checked' ? Math.max(0, revBoost) : 0;
    onUpdateDb((prev) => {
      const nextSubs = prev.submissions.map((s) =>
        s.id === reviewingSub.id
          ? {
              ...s,
              status,
              scoreBoost: boost || s.scoreBoost,
              skillId: revSkillId || s.skillId,
              trainerNote: revNote.trim() || s.trainerNote,
            }
          : s
      );
      const nextSkills =
        status === 'checked' && boost > 0 && revSkillId
          ? prev.skills.map((sk) => {
              if (sk.id !== revSkillId) return sk;
              const nextPct = Math.min(100, sk.currentPct + boost);
              return {
                ...sk,
                currentPct: nextPct,
                updatedAt: today,
                history: [...sk.history, { date: today, pct: nextPct, note: `+${boost}% Assignment Checked` }],
              };
            })
          : prev.skills;
      return { ...prev, submissions: nextSubs, skills: nextSkills };
    });
    haptic(16);
    setReviewingSub(null);
    setRevNote('');
    flash(status === 'checked' ? `Approved! +${boost}% skill boost awarded.` : 'Marked as Needs Retry.');
  };

  const saveSyncSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const globalCfg: RemoteAppConfig = {
      id: 'global',
      geminiApiKeys: geminiKey.trim(),
      googleFormUrl: gFormUrl.trim(),
      googleSheetJsonUrl: gSheetUrl.trim(),
      announcementBanner: announcementBanner.trim(),
      latestAppVersion: latestAppVersion.trim(),
      updateUrl: updateUrl.trim(),
      updatedAt: new Date().toISOString(),
    };
    onUpdateDb((prev) => ({
      ...prev,
      remoteConfig: [
        ...(prev.remoteConfig || []).filter((c) => c.id !== 'global'),
        globalCfg,
      ],
      settings: {
        ...prev.settings,
        googleFormUrl: gFormUrl.trim(),
        googleSheetJsonUrl: gSheetUrl.trim(),
        geminiApiKey: geminiKey.trim(),
        announcementBanner: announcementBanner.trim(),
        latestAppVersion: latestAppVersion.trim(),
        updateUrl: updateUrl.trim(),
      },
    }));
    flash('Saved & pushed to all student phones!');
  };

  const saveHoliday = (e: React.FormEvent) => {
    e.preventDefault();
    if (!holDate || !holTitle.trim()) return;
    const rec: HolidayRecord = {
      id: uid('hol'),
      date: holDate,
      title: holTitle.trim(),
      batchIds: batchFilter === 'all' ? ['all'] : [batchFilter],
      createdBy: admin.id,
      createdAt: new Date().toISOString(),
    };
    onUpdateDb((prev) => ({
      ...prev,
      holidays: [...(prev.holidays || []).filter((h) => !(h.date === rec.date && h.batchIds.join(',') === rec.batchIds.join(','))), rec],
    }));
    setShowHolidayModal(false);
    setHolTitle('Holiday');
    haptic(14);
    flash(`Holiday marked for ${formatShortDate(rec.date)}!`);
  };

  const markTodayHolidayQuick = () => {
    const existing = (db.holidays || []).find((h) => h.date === today);
    if (existing) {
      setShowHolidayModal(true);
      return;
    }
    const rec: HolidayRecord = {
      id: uid('hol'),
      date: today,
      title: 'Centre Holiday',
      batchIds: batchFilter === 'all' ? ['all'] : [batchFilter],
      createdBy: admin.id,
      createdAt: new Date().toISOString(),
    };
    onUpdateDb((prev) => ({ ...prev, holidays: [...(prev.holidays || []), rec] }));
    haptic(16);
    flash('Today marked as Holiday for students!');
  };

  const saveScheduledEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!evForm.title.trim() || !evForm.date) return;
    const ev: ScheduledEvent = {
      id: uid('ev'),
      kind: evForm.kind,
      title: evForm.title.trim(),
      description: evForm.description.trim(),
      date: evForm.date,
      time: evForm.time || undefined,
      batchIds: evForm.batchIds.length ? evForm.batchIds : [batchFilter === 'all' ? 'all' : batchFilter],
      createdBy: admin.id,
      createdAt: new Date().toISOString(),
    };
    onUpdateDb((prev) => ({
      ...prev,
      scheduledEvents: [...(prev.scheduledEvents || []), ev],
    }));
    setEvForm({ kind: 'test', title: '', description: '', date: todayISO(), time: '10:30', batchIds: [] });
    setShowScheduleModal(false);
    haptic(16);
    flash(`Scheduled ${ev.kind} for ${formatShortDate(ev.date)}!`);
  };

  const applyScannedAttendance = (records: AttendanceRecord[], summary: string) => {
    onUpdateDb((prev) => {
      const next = [...prev.attendance];
      for (const rec of records) {
        const idx = next.findIndex((a) => a.studentId === rec.studentId && a.date === rec.date);
        if (idx >= 0) next[idx] = { ...next[idx], ...rec };
        else next.unshift(rec);
      }
      return { ...prev, attendance: next };
    });
    flash(summary);
  };

  const exportCsvReport = () => {
    const headers = ['Student Name', 'Roll No', 'Batch', 'Phone', 'Attendance %', 'Days Present', 'Syllabus Done', 'Duolingo Streak', 'Duolingo Today', 'EOD Today'];
    const rows = students.map((s) => {
      const b = db.batches.find((x) => x.id === s.batchId);
      const att = db.attendance.filter((a) => a.studentId === s.id);
      const pres = att.filter((a) => a.status === 'present' || a.status === 'late').length;
      const pct = att.length ? Math.round((pres / att.length) * 100) : 0;
      const sylDone = db.syllabusProgress.filter((p) => p.studentId === s.id && p.completed).length;
      const duoLogs = db.duolingoLogs.filter((l) => l.studentId === s.id).sort((a, b2) => b2.date.localeCompare(a.date));
      const duoToday = duoLogs.some((l) => l.date === today) ? 'YES' : 'NO';
      const eodToday = db.dailyFeedback.some((f) => f.studentId === s.id && f.date === today) ? 'YES' : 'NO';
      return [s.name, s.rollNo, b?.name || '', s.phone, `${pct}%`, pres, sylDone, duoLogs[0]?.streakDays || 0, duoToday, eodToday];
    });
    downloadCsvFile(`NLS_Report_${today}.csv`, headers, rows);
    flash('CSV report downloaded!');
  };

  return (
    <div className="px-4 pt-2 pb-16 space-y-4 nls-fade-in">
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 pointer-events-none px-4 py-2 rounded-full bg-[#082B1E] border border-[#10B981]/60 text-xs font-bold text-[#6EE7B7] shadow-lg whitespace-nowrap">
          {toast}
        </div>
      )}

      {/* Admin Hero Strip */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-extrabold">Trainer Dashboard</h2>
          <p className="text-xs text-[#8E8E98] flex items-center gap-1.5">
            {admin.name}
            <span
              className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                driveStatus === 'live' ? 'bg-[#082B1E] text-[#34D399]' : 'bg-[#2E2009] text-[#FBBF24]'
              }`}
            >
              {driveStatus === 'live' ? 'Synced' : 'Offline'}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="tap w-9 h-9 rounded-full bg-[#1A1014] border border-[#442029] flex items-center justify-center text-[#FDA4AF]"
          title="Logout"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>

      {/* Batch Filter Chips + Add New Batch */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => setBatchFilter('all')}
          className={`tap shrink-0 px-3.5 py-2 rounded-full text-xs font-bold border ${
            batchFilter === 'all' ? 'nls-grad-bg text-white border-transparent' : 'bg-[#0B0B0D] border-[#1F1F26] text-[#8E8E98]'
          }`}
        >
          All Batches ({db.batches.length})
        </button>
        {db.batches.map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={() => setBatchFilter(b.id)}
            className={`tap shrink-0 px-3.5 py-2 rounded-full text-xs font-semibold border ${
              batchFilter === b.id
                ? 'bg-[#201A33] border-[#8B5CF6] text-[#F5F5F7]'
                : 'bg-[#0B0B0D] border-[#1F1F26] text-[#8E8E98]'
            }`}
          >
            {b.name}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setShowAddBatch(true)}
          className="tap shrink-0 px-3.5 py-2 rounded-full text-xs font-bold bg-[#121216] border border-dashed border-[#38BDF8]/60 text-[#38BDF8] flex items-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" /> Add Batch
        </button>
      </div>

      {/* Section Tabs */}
      <div className="grid grid-cols-6 gap-1 p-1 rounded-2xl bg-[#0B0B0D] border border-[#1F1F26]">
        {[
          { id: 'overview', label: 'Home', icon: TrendingUp },
          { id: 'live', label: 'Live', icon: CalendarCheck2 },
          { id: 'students', label: 'Students', icon: Users },
          { id: 'assignments', label: 'Tasks', icon: ClipboardList },
          { id: 'submissions', label: 'Review', icon: CheckCircle2 },
          { id: 'settings', label: 'Sync', icon: Settings },
        ].map((t) => {
          const Icon = t.icon;
          const active = section === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id as AdminSection)}
              className={`tap flex flex-col items-center justify-center py-2 rounded-xl text-[9.5px] font-semibold relative ${
                active ? 'bg-[#1A1A23] text-[#F5F5F7] border border-[#2B2B3A]' : 'text-[#8E8E98]'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              {t.label}
              {t.id === 'submissions' && pendingSubs.length > 0 && (
                <span className="absolute top-1 right-1.5 w-2 h-2 rounded-full bg-[#EF4444]" />
              )}
            </button>
          );
        })}
      </div>

      {/* SECTION: DEDICATED LIVE HUB & ATTENDANCE CALENDAR */}
      {section === 'live' && (
        <TrainerLiveHub
          admin={admin}
          db={db}
          batchFilter={batchFilter}
          students={students}
          onOpenChatWith={onOpenChatWith}
          onSelectStudent={(st) => setSelectedStudent(st)}
        />
      )}

      {/* SECTION: OVERVIEW */}
      {section === 'overview' && (
        <div className="space-y-4">
          {/* Quick KPIs */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3.5 rounded-2xl bg-[#0B0B0D] border border-[#1F1F26]">
              <div className="text-2xl font-extrabold">{students.length}</div>
              <div className="text-[11px] text-[#8E8E98]">Active Students</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-[#0B0B0D] border border-[#1F1F26]">
              <div className="text-2xl font-extrabold text-[#FBBF24]">{pendingSubs.length}</div>
              <div className="text-[11px] text-[#8E8E98]">Pending Reviews</div>
            </div>
          </div>

          {/* AI Attendance Book Scanner + Export Row */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setShowScanner(true)}
              className="tap py-3 px-3 rounded-2xl bg-[#1C1230] border border-[#8B5CF6]/55 text-xs font-bold text-[#E9D5FF] flex items-center justify-center gap-1.5"
            >
              <Sparkles className="w-4 h-4 text-[#C084FC]" />
              Scan Diary (AI)
            </button>
            <button
              type="button"
              onClick={exportCsvReport}
              className="tap py-3 px-3 rounded-2xl bg-[#0D1E19] border border-[#10B981]/45 text-xs font-bold text-[#6EE7B7] flex items-center justify-center gap-1.5"
            >
              <Download className="w-4 h-4 text-[#34D399]" />
              Export CSV
            </button>
          </div>

          {/* Quick Actions */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setShowAddAssignment(true)}
              className="tap py-3 px-2 rounded-2xl nls-grad-bg text-white text-[11px] font-bold flex flex-col items-center gap-1"
            >
              <Plus className="w-4 h-4" />
              Post Task
            </button>
            <button
              type="button"
              onClick={() => {
                setStForm({
                  id: '',
                  name: '',
                  rollNo: '',
                  batchId: batchFilter === 'all' ? db.batches[0]?.id || '' : batchFilter,
                  phone: '',
                  pin: '1234',
                  area: 'Vasind, Thane',
                  startDate: today,
                });
                setShowAddStudent(true);
              }}
              className="tap py-3 px-2 rounded-2xl bg-[#121216] border border-[#242430] text-[11px] font-bold flex flex-col items-center gap-1"
            >
              <Users className="w-4 h-4 text-[#38BDF8]" />
              Add Student
            </button>
            <button
              type="button"
              onClick={() => setShowBroadcast(true)}
              className="tap py-3 px-2 rounded-2xl bg-[#121216] border border-[#242430] text-[11px] font-bold flex flex-col items-center gap-1"
            >
              <Megaphone className="w-4 h-4 text-[#FBBF24]" />
              Broadcast
            </button>
          </div>

          {/* Holiday Quick Row (Mark Today Holiday + Manage Holidays / Schedule Event) */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={markTodayHolidayQuick}
              className="tap py-2.5 px-3 rounded-2xl bg-[#1C1230] border border-[#8B5CF6]/45 text-[11.5px] font-bold text-[#E9D5FF] flex items-center justify-center gap-1.5"
            >
              <CalendarDays className="w-4 h-4 text-[#C084FC]" />
              {(db.holidays || []).some((h) => h.date === today) ? 'Manage Holidays' : 'Mark Today Holiday'}
            </button>
            <button
              type="button"
              onClick={() => setShowScheduleModal(true)}
              className="tap py-2.5 px-3 rounded-2xl bg-[#12202E] border border-[#38BDF8]/40 text-[11.5px] font-bold text-[#BAE6FD] flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4 text-[#38BDF8]" />
              Schedule Test / Event
            </button>
          </div>

          {/* AMBER ALERT LIST: Late Check-Ins & Early Check-Outs Today */}
          {(() => {
            const timingAlerts = db.attendance.filter(
              (a) =>
                a.date === today &&
                (batchFilter === 'all' || a.batchId === batchFilter) &&
                (a.status === 'late' || a.earlyLeave)
            );
            if (timingAlerts.length === 0) return null;
            return (
              <div className="p-4 rounded-3xl bg-[#261B08] border border-[#F59E0B]/45 space-y-2">
                <div className="flex items-center gap-2 text-[#FBBF24] font-bold text-sm">
                  <AlertTriangle className="w-4 h-4" />
                  Late / Early Leave Today ({timingAlerts.length})
                </div>
                <div className="space-y-1.5">
                  {timingAlerts.map((a) => {
                    const st = db.users.find((u) => u.id === a.studentId);
                    const bt = db.batches.find((b) => b.id === a.batchId);
                    return (
                      <div key={a.id} className="p-2.5 rounded-2xl bg-[#121216] border border-[#F59E0B]/30 text-xs space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#F5F5F7] truncate">{st?.name || 'Student'}</span>
                          <span className="text-[10px] text-[#8E8E98] shrink-0">{bt?.name || ''}</span>
                        </div>
                        {a.status === 'late' && (
                          <div className="text-[11px] text-[#FBBF24]">
                            Late Check-In {a.timeIn ? `at ${a.timeIn}` : ''}: {a.reason || 'Reason not given'}
                          </div>
                        )}
                        {a.earlyLeave && (
                          <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] text-[#FB7185]">
                            <span>
                              Early Check-Out {a.timeOut ? `at ${a.timeOut}` : ''}: {a.earlyLeaveReason || 'Reason not given'}
                              {a.earlyLeaveParentPhone ? ` • Parent: ${a.earlyLeaveParentPhone}` : ''}
                            </span>
                            {a.earlyLeaveParentPhone && (
                              <a
                                href={`tel:${a.earlyLeaveParentPhone}`}
                                className="px-2 py-0.5 rounded-full bg-[#3B101A] border border-[#FB7185]/40 text-[#FDA4AF] text-[10px] font-bold flex items-center gap-1"
                              >
                                <Phone className="w-2.5 h-2.5" /> Call Parent
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* RED ALERT LIST: Missing Today's EOD Feedback */}
          <div className="p-4 rounded-3xl bg-[#1A090D] border border-[#EF4444]/40 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[#FDA4AF] font-bold text-sm">
                <AlertTriangle className="w-4 h-4" />
                Missing Today's EOD Feedback ({missingFeedbackStudents.length})
              </div>
              <button
                type="button"
                onClick={async () => {
                  setSyncing(true);
                  const n = await onSyncGoogleSheet();
                  setSyncing(false);
                  flash(`Sync complete (${n} new).`);
                }}
                className="text-[11px] font-semibold text-[#38BDF8] flex items-center gap-1"
              >
                <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} /> Refresh
              </button>
            </div>
            {missingFeedbackStudents.length === 0 ? (
              <p className="text-xs text-[#6EE7B7]">Every student in this filter submitted today's feedback!</p>
            ) : (
              <div className="space-y-1.5">
                {missingFeedbackStudents.map((s) => {
                  const b = db.batches.find((x) => x.id === s.batchId);
                  const pair = [admin.id, s.id].sort().join('_');
                  return (
                    <div
                      key={s.id}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-black/40 border border-[#EF4444]/25"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#F5F5F7] truncate">{s.name}</div>
                        <div className="text-[10px] text-[#FDA4AF]/80">{b?.name} • {s.rollNo}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenChatWith(`dm:${pair}`)}
                        className="tap px-2.5 py-1 rounded-full bg-[#3B101A] text-[#FDA4AF] text-[10px] font-bold"
                      >
                        Remind
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION: STUDENTS */}
      {section === 'students' && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => {
              setStForm({
                id: '',
                name: '',
                rollNo: '',
                batchId: batchFilter === 'all' ? db.batches[0]?.id || '' : batchFilter,
                phone: '',
                pin: '1234',
                area: 'Vasind, Thane',
                startDate: today,
              });
              setShowAddStudent(true);
            }}
            className="tap w-full h-11 rounded-2xl nls-grad-bg text-white text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Create New Student Account
          </button>

          {students.length === 0 && (
            <div className="p-8 rounded-2xl bg-[#0B0B0D] border border-[#1F1F26] text-center text-xs text-[#8E8E98] space-y-1">
              <div className="font-bold text-[#F5F5F7]">No students in this batch yet</div>
              <p>Tap &quot;Create New Student Account&quot; above or pull down to refresh.</p>
            </div>
          )}

          {students.map((s) => {
            const b = db.batches.find((x) => x.id === s.batchId);
            const myAtt = db.attendance.filter((a) => a.studentId === s.id);
            const pres = myAtt.filter((a) => a.status === 'present' || a.status === 'late').length;
            const attPct = myAtt.length ? Math.round((pres / myAtt.length) * 100) : 0;
            const mySkills = db.skills.filter((sk) => sk.studentId === s.id);
            const gain = mySkills.length
              ? Math.round(mySkills.reduce((acc, sk) => acc + (sk.currentPct - sk.day1Pct), 0) / mySkills.length)
              : 0;
            const hasFb = db.dailyFeedback.some((f) => f.studentId === s.id && f.date === today);
            const duoLogs = db.duolingoLogs.filter((l) => l.studentId === s.id).sort((a, b2) => b2.date.localeCompare(a.date));
            const duoToday = duoLogs.some((l) => l.date === today);
            const sylDone = db.syllabusProgress.filter((p) => p.studentId === s.id && p.completed).length;
            const pair = [admin.id, s.id].sort().join('_');

            return (
              <div key={s.id} className="p-3.5 rounded-2xl bg-[#0B0B0D] border border-[#1F1F26] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#F5F5F7] truncate">{s.name}</div>
                    <div className="text-[11px] text-[#8E8E98]">
                      {b?.name} • {s.rollNo} • PIN: {s.pin}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      className={`text-[9.5px] font-bold px-2 py-0.5 rounded-full ${
                        duoToday ? 'bg-[#10260A] text-[#7CE02E]' : 'bg-[#1B1B24] text-[#8E8E98]'
                      }`}
                    >
                      🦉 {duoLogs[0]?.streakDays || 0}d
                    </span>
                    <span
                      className={`text-[9.5px] font-bold px-2 py-0.5 rounded-full ${
                        hasFb ? 'bg-[#082B1E] text-[#34D399]' : 'bg-[#2C0F16] text-[#FB7185]'
                      }`}
                    >
                      {hasFb ? 'EOD OK' : 'NO EOD'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3 text-[11px] text-[#A1A1AA]">
                  <span>Att: <strong className="text-[#F5F5F7]">{attPct}%</strong></span>
                  <span>Skill: <strong className="text-[#34D399]">+{gain}%</strong></span>
                  <span className="flex items-center gap-0.5"><BookOpen className="w-3 h-3 text-[#38BDF8]" /> {sylDone} done</span>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedStudent(s)}
                    className="tap py-1.5 rounded-xl bg-[#14141C] border border-[#242430] text-[10.5px] font-semibold"
                  >
                    Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => setCvStudent(s)}
                    className="tap py-1.5 rounded-xl bg-[#14141C] border border-[#242430] text-[10.5px] font-semibold text-[#A78BFA] flex items-center justify-center gap-1"
                  >
                    <FileBadge2 className="w-3 h-3" /> CV
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStForm({
                        id: s.id,
                        name: s.name,
                        rollNo: s.rollNo,
                        batchId: s.batchId,
                        phone: s.phone,
                        pin: s.pin,
                        area: s.area || '',
                        startDate: s.startDate,
                      });
                      setShowAddStudent(true);
                    }}
                    className="tap py-1.5 rounded-xl bg-[#14141C] border border-[#242430] text-[10.5px] font-semibold"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenChatWith(`dm:${pair}`)}
                    className="tap py-1.5 rounded-xl bg-[#12202E] border border-[#38BDF8]/30 text-[10.5px] font-semibold text-[#38BDF8] flex items-center justify-center gap-1"
                  >
                    <MessageCircle className="w-3 h-3" /> Chat
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* SECTION: ASSIGNMENTS & SCHEDULED EVENTS */}
      {section === 'assignments' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setShowAddAssignment(true)}
              className="tap h-11 rounded-2xl nls-grad-bg text-white text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Post Task
            </button>
            <button
              type="button"
              onClick={() => setShowScheduleModal(true)}
              className="tap h-11 rounded-2xl bg-[#12202E] border border-[#38BDF8]/45 text-[#BAE6FD] text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <CalendarDays className="w-4 h-4 text-[#38BDF8]" /> Schedule Event
            </button>
          </div>

          {db.assignments
            .filter((a) => batchFilter === 'all' || a.batchIds.includes(batchFilter) || a.batchIds.includes('all'))
            .map((a) => {
              const isReadMode = a.completionMode === 'read_understand';
              const targetCount = db.users.filter(
                (u) => u.role === 'student' && (a.batchIds.includes('all') || a.batchIds.includes(u.batchId))
              ).length;
              const taskSubs = db.submissions.filter((s) => s.assignmentId === a.id);
              const doneCount = taskSubs.filter((s) => s.status !== 'retry').length;
              const understoodCount = taskSubs.filter((s) => Boolean(s.understood)).length;

              return (
                <div
                  key={a.id}
                  onClick={() => {
                    haptic(8);
                    setViewingAssignment(a);
                  }}
                  className="p-3.5 rounded-2xl bg-[#0B0B0D] border border-[#1F1F26] space-y-2 cursor-pointer active:scale-[0.99] transition-transform"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap mb-1">
                        {isReadMode ? (
                          <span className="inline-flex items-center gap-1 text-[9.5px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#0E2433] text-[#38BDF8]">
                            <BookOpenCheck className="w-2.5 h-2.5" /> Read & Understand
                          </span>
                        ) : (
                          <span className="text-[9.5px] font-semibold uppercase px-2 py-0.5 rounded-full bg-[#191923] text-[#A78BFA]">
                            {a.type}
                          </span>
                        )}
                      </div>
                      <div className="text-sm font-bold text-[#F5F5F7] truncate">{a.title}</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => setViewingAssignment(a)}
                        className="tap w-7 h-7 rounded-full bg-[#14141C] border border-[#242430] flex items-center justify-center text-[#A1A1AA]"
                        title="Open Fullscreen Viewer"
                        aria-label="Open fullscreen"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                      </button>
                      {confirmDelAssignId === a.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteAssignment(a.id);
                              setConfirmDelAssignId(null);
                              haptic(12);
                              flash('Assignment deleted.');
                            }}
                            className="tap px-2 py-0.5 rounded-full bg-[#EF4444] text-white text-[10px] font-bold"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelAssignId(null)}
                            className="px-1.5 py-0.5 text-[10px] text-[#8E8E98]"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDelAssignId(a.id)}
                          className="tap w-7 h-7 rounded-full bg-[#1A1014] border border-[#442029] flex items-center justify-center text-[#FB7185]"
                          title="Delete Assignment (Admin only)"
                          aria-label="Delete assignment"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-[#A1A1AA] line-clamp-2">{a.description}</p>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="text-[10.5px] text-[#8E8E98] truncate">
                      Due: {formatShortDate(a.dueDate)} {formatShortTime(a.dueDate)} •{' '}
                      {a.batchIds.map((id) => db.batches.find((b) => b.id === id)?.name || id).join(', ')}
                    </div>
                    <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#082B1E] text-[#34D399]">
                      {isReadMode
                        ? `${doneCount}/${targetCount} read (${understoodCount} ✓)`
                        : `${doneCount}/${targetCount} sent`}
                    </span>
                  </div>
                </div>
              );
            })}

          {/* Scheduled Future Tests, Events & Assignments */}
          {(db.scheduledEvents || []).length > 0 && (
            <div className="space-y-2 pt-2">
              <div className="text-xs font-bold text-[#38BDF8] uppercase tracking-wider">
                Scheduled Upcoming ({(db.scheduledEvents || []).length})
              </div>
              {(db.scheduledEvents || [])
                .filter((ev) => batchFilter === 'all' || ev.batchIds.includes(batchFilter) || ev.batchIds.includes('all'))
                .sort((a, b) => a.date.localeCompare(b.date))
                .map((ev) => (
                  <div key={ev.id} className="p-3 rounded-2xl bg-[#0B0B0D] border border-[#1F1F26] flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-2 py-0.5 rounded-full text-[9.5px] font-bold uppercase bg-[#12202E] text-[#38BDF8]">
                          {ev.kind}
                        </span>
                        <span className="text-[10.5px] text-[#8E8E98]">
                          {formatShortDate(ev.date)}{ev.time ? ` • ${ev.time}` : ''}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-[#F5F5F7] truncate">{ev.title}</div>
                      {ev.description && <div className="text-[11px] text-[#A1A1AA] line-clamp-2">{ev.description}</div>}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteScheduledEvent(ev.id);
                        haptic(10);
                        flash('Scheduled item removed.');
                      }}
                      className="tap w-7 h-7 rounded-full bg-[#1A1014] border border-[#442029] flex items-center justify-center text-[#FB7185] shrink-0"
                      aria-label="Delete scheduled item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* SECTION: SUBMISSIONS REVIEW */}
      {section === 'submissions' && (
        <div className="space-y-3">
          {filteredSubs.length === 0 ? (
            <div className="p-8 text-center rounded-2xl bg-[#0B0B0D] border border-[#1F1F26] text-xs text-[#8E8E98]">
              No submissions yet in this batch.
            </div>
          ) : (
            filteredSubs
              .slice()
              .sort((a, b) => (a.status === 'pending' ? -1 : 1) - (b.status === 'pending' ? -1 : 1))
              .map((sub) => {
                const st = db.users.find((u) => u.id === sub.studentId);
                const asg = db.assignments.find((a) => a.id === sub.assignmentId);
                return (
                  <div key={sub.id} className="p-3.5 rounded-2xl bg-[#0B0B0D] border border-[#1F1F26] space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-bold truncate">{st?.name || 'Student'}</div>
                        <div className="text-[11px] text-[#A78BFA] truncate">{asg?.title}</div>
                      </div>
                      <span
                        className={`shrink-0 text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full ${
                          sub.status === 'checked'
                            ? 'bg-[#082B1E] text-[#34D399]'
                            : sub.status === 'retry'
                            ? 'bg-[#2C0F16] text-[#FB7185]'
                            : 'bg-[#2E2009] text-[#FBBF24]'
                        }`}
                      >
                        {sub.status}
                      </span>
                    </div>
                    {sub.textAnswer && (
                      <p className="text-xs text-[#D4D4D8] bg-[#121216] border border-[#1F1F26] p-2.5 rounded-xl whitespace-pre-wrap">
                        {sub.textAnswer}
                      </p>
                    )}
                    {sub.mediaUrl && sub.mediaType === 'image' && (
                      <MediaImg src={sub.mediaUrl} alt="Submission" className="w-full max-h-56 object-contain rounded-xl bg-black border border-[#1F1F26]" />
                    )}
                    {sub.trainerNote && (
                      <div className="text-[11px] text-[#6EE7B7]">Trainer note: {sub.trainerNote}</div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setReviewingSub(sub);
                        setRevNote(sub.trainerNote || '');
                        setRevBoost(sub.scoreBoost || 5);
                        const firstSkill = db.skills.find((sk) => sk.studentId === sub.studentId);
                        setRevSkillId(sub.skillId || firstSkill?.id || '');
                      }}
                      className="tap w-full h-9 rounded-xl bg-[#191924] border border-[#2C2C3C] text-xs font-bold text-[#38BDF8]"
                    >
                      Check & Award Skill Boost
                    </button>
                  </div>
                );
              })
          )}
        </div>
      )}

      {/* SECTION: SETTINGS & GOOGLE FORM SYNC */}
      {section === 'settings' && (
        <div className="space-y-3">
          <form onSubmit={saveSyncSettings} className="p-4 rounded-3xl bg-[#0B0B0D] border border-[#1F1F26] space-y-3">
            <h3 className="text-sm font-bold">Daily Google Form & Auto-Sync</h3>
            <div>
              <label className="block text-[11px] text-[#8E8E98] mb-1">Google Form URL (for Students)</label>
              <input
                type="url"
                value={gFormUrl}
                onChange={(e) => setGFormUrl(e.target.value)}
                placeholder="https://docs.google.com/forms/d/..."
                className="w-full h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-xs text-[#F5F5F7] focus:outline-none focus:border-[#8B5CF6]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#8E8E98] mb-1">Google Sheet / Apps Script JSON Web App URL</label>
              <input
                type="url"
                value={gSheetUrl}
                onChange={(e) => setGSheetUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="w-full h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-xs text-[#F5F5F7] focus:outline-none focus:border-[#8B5CF6]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#8E8E98] mb-1">
                Extra Gemini API Key(s) ({getActiveKeyCount(geminiKey)} active in rotation)
              </label>
              <input
                type="password"
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                placeholder="Optional: paste more keys separated by commas"
                className="w-full h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-xs text-[#F5F5F7] focus:outline-none focus:border-[#8B5CF6]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#8E8E98] mb-1">
                Live Announcement Banner (shows instantly on all phones — no reinstall)
              </label>
              <input
                type="text"
                value={announcementBanner}
                onChange={(e) => setAnnouncementBanner(e.target.value)}
                placeholder="Optional: e.g. Holiday tomorrow — batch starts Monday 10:15 AM"
                className="w-full h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-xs text-[#F5F5F7] focus:outline-none focus:border-[#8B5CF6]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-[#8E8E98] mb-1">Latest App Version</label>
                <input
                  type="text"
                  value={latestAppVersion}
                  onChange={(e) => setLatestAppVersion(e.target.value)}
                  placeholder="e.g. 1.2"
                  className="w-full h-10 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-xs text-[#F5F5F7] focus:outline-none focus:border-[#8B5CF6]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#8E8E98] mb-1">Update Download Link</label>
                <input
                  type="url"
                  value={updateUrl}
                  onChange={(e) => setUpdateUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full h-10 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-xs text-[#F5F5F7] focus:outline-none focus:border-[#8B5CF6]"
                />
              </div>
            </div>
            <button type="submit" className="tap w-full h-11 rounded-xl nls-grad-bg text-white text-xs font-bold">
              Save &amp; Push Live to All Phones
            </button>
            <button
              type="button"
              onClick={async () => {
                setSyncing(true);
                const n = await onSyncGoogleSheet();
                setSyncing(false);
                flash(`Sync finished (${n} new matched).`);
              }}
              className="tap w-full h-10 rounded-xl bg-[#14141C] border border-[#242430] text-xs font-semibold text-[#38BDF8] flex items-center justify-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              Sync Google Sheet Now
            </button>
            <p className="text-[10.5px] text-[#8E8E98]">{db.settings.lastSyncStatus}</p>
          </form>

          {/* Sync Connection Settings */}
          <div className="p-4 rounded-3xl bg-[#0B0B0D] border border-[#1F1F26] space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-[#34D399]" />
                NLS Cloud Sync
              </h3>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  driveStatus === 'live' ? 'bg-[#082B1E] text-[#34D399]' : 'bg-[#2E2009] text-[#FBBF24]'
                }`}
              >
                {driveStatus === 'live' ? 'LIVE SYNC' : 'NOT CONNECTED'}
              </span>
            </div>
            <p className="text-[11px] text-[#8E8E98] leading-relaxed">
              Manage the live sync connection for chats, PDFs, photos, voice notes, and attendance across all phones.
            </p>
            <input
              type="url"
              value={gdInput}
              onChange={(e) => setGdInput(e.target.value)}
              placeholder="Paste sync web app URL..."
              className="w-full h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-xs"
            />
            <div className="flex gap-2">
              <button
                type="button"
                disabled={gdBusy || !gdInput.trim()}
                onClick={async () => {
                  setGdBusy(true);
                  const res = await onConnectDrive(gdInput.trim());
                  setGdBusy(false);
                  flash(res.message);
                }}
                className="tap flex-1 h-10 rounded-xl nls-grad-bg text-white text-xs font-bold disabled:opacity-50"
              >
                {gdBusy ? 'Connecting...' : 'Save & Connect'}
              </button>
              {driveStatus === 'live' && (
                <button
                  type="button"
                  onClick={() => {
                    onDisconnectDrive();
                    setGdInput('');
                    flash('Disconnected — switched to local mode.');
                  }}
                  className="tap px-3 h-10 rounded-xl bg-[#1A1014] border border-[#442029] text-xs font-semibold text-[#FDA4AF]"
                >
                  Disconnect
                </button>
              )}
            </div>
          </div>

          {/* System Health, Backups & Reliability */}
          {(() => {
            const metrics = getRuntimeMetrics();
            const backups = listBackups();
            return (
              <div className="p-4 rounded-3xl bg-[#0B0B0D] border border-[#1F1F26] space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#34D399]" />
                    Performance, Safety &amp; Backups
                  </h3>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#082B1E] text-[#34D399] uppercase">
                    {metrics.circuitState}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2.5 rounded-2xl bg-[#121216] border border-[#1F1F26]">
                    <div className="text-sm font-extrabold text-[#38BDF8]">{metrics.p95Ms} ms</div>
                    <div className="text-[9.5px] text-[#8E8E98]">p95 Latency</div>
                  </div>
                  <div className="p-2.5 rounded-2xl bg-[#121216] border border-[#1F1F26]">
                    <div className="text-sm font-extrabold text-[#34D399]">{metrics.cacheHitPct}%</div>
                    <div className="text-[9.5px] text-[#8E8E98]">Cache Hits</div>
                  </div>
                  <div className="p-2.5 rounded-2xl bg-[#121216] border border-[#1F1F26]">
                    <div className="text-sm font-extrabold text-[#FBBF24]">{metrics.queueSize}</div>
                    <div className="text-[9.5px] text-[#8E8E98]">Retry Queue</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const snap = createBackupSnapshot(db, 'Manual backup');
                      downloadJsonBackup(db, 'nls-attendance-backup');
                      flash(snap ? `Backup saved (${snap.sizeKB} KB)` : 'Backup JSON downloaded.');
                    }}
                    className="tap h-10 rounded-xl bg-[#14141C] border border-[#242430] text-[11px] font-bold text-[#F5F5F7] flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5 text-[#38BDF8]" /> Export Backup
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await flushOfflineSyncQueue(driveUrl);
                      flash(`Flushed ${res.flushed} queued item(s) (${res.remaining} left).`);
                    }}
                    className="tap h-10 rounded-xl bg-[#14141C] border border-[#242430] text-[11px] font-bold text-[#F5F5F7] flex items-center justify-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-[#34D399]" /> Flush Queue
                  </button>
                </div>

                {backups.length > 0 && (
                  <div className="space-y-1.5 pt-1 border-t border-[#18181F]">
                    <div className="text-[10.5px] text-[#8E8E98] font-semibold">Saved Local Rollback Points</div>
                    {backups.slice(0, 2).map((bk) => (
                      <div key={bk.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#121216] border border-[#1F1F26] text-[11px]">
                        <div className="min-w-0">
                          <div className="font-bold text-[#F5F5F7] truncate">{bk.label}</div>
                          <div className="text-[10px] text-[#8E8E98]">
                            {formatShortDate(bk.createdAt)} {formatShortTime(bk.createdAt)} • {bk.sizeKB} KB
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            try {
                              const parsed = JSON.parse(bk.data) as AppDatabase;
                              if (parsed?.users && parsed?.batches) {
                                onUpdateDb(() => parsed);
                                flash('Rolled back to saved snapshot!');
                              }
                            } catch {
                              flash('Could not restore snapshot.');
                            }
                          }}
                          className="tap shrink-0 px-2.5 py-1 rounded-lg bg-[#1A202E] text-[#38BDF8] font-bold text-[10px] flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" /> Restore
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5 text-[9.5px] font-bold">
                  {['WebP', 'Lazy Load', 'TTL Cache', 'Circuit Breaker', 'Timeouts', 'Idempotency', 'Rate Limit', 'PIN Hash', 'XSS Safe', 'RBAC'].map((tag) => (
                    <span key={tag} className="px-2 py-0.5 rounded-full bg-[#121216] border border-[#242430] text-[#A1A1AA]">
                      ✓ {tag}
                    </span>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* MODAL: Add Batch */}
      {showAddBatch && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <form onSubmit={createBatch} className="w-full max-w-[400px] bg-[#0B0B0D] border border-[#1F1F26] rounded-3xl p-4 space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-bold">Add New Batch</h3>
              <button type="button" onClick={() => setShowAddBatch(false)} className="w-8 h-8 rounded-full bg-[#16161E] flex items-center justify-center">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              required
              value={newBatchName}
              onChange={(e) => setNewBatchName(e.target.value)}
              placeholder="e.g. ITES Batch 3"
              className="w-full h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-sm"
            />
            <select
              value={newBatchStream}
              onChange={(e) => setNewBatchStream(e.target.value as StreamType)}
              className="w-full h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-sm"
            >
              <option value="ITES">ITES / BPO</option>
              <option value="Logistics">Logistics & Supply Chain</option>
              <option value="Other">Other Vocational Stream</option>
            </select>
            <button type="submit" className="tap w-full h-11 rounded-xl nls-grad-bg text-white font-bold text-sm">
              Create Batch
            </button>
          </form>
        </div>
      )}

      {/* MODAL: Add / Edit Student */}
      {showAddStudent && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-end sm:items-center justify-center p-3">
          <form onSubmit={saveStudent} className="w-full max-w-[420px] max-h-[90vh] overflow-y-auto bg-[#0B0B0D] border border-[#1F1F26] rounded-3xl p-4 space-y-2.5">
            <div className="flex justify-between items-center mb-1">
              <h3 className="text-base font-bold">{stForm.id ? 'Edit Student' : 'New Student Account'}</h3>
              <button type="button" onClick={() => setShowAddStudent(false)} className="w-8 h-8 rounded-full bg-[#16161E] flex items-center justify-center">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input required placeholder="Full Name" value={stForm.name} onChange={(e) => setStForm({ ...stForm, name: e.target.value })} className="w-full h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-sm" />
            <input placeholder="Roll No / Student ID" value={stForm.rollNo} onChange={(e) => setStForm({ ...stForm, rollNo: e.target.value })} className="w-full h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-sm" />
            <select value={stForm.batchId} onChange={(e) => setStForm({ ...stForm, batchId: e.target.value })} className="w-full h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-sm">
              {db.batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <input required placeholder="Mobile Number" value={stForm.phone} onChange={(e) => setStForm({ ...stForm, phone: e.target.value })} className="w-full h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-sm" />
            <div className="grid grid-cols-2 gap-2">
              <input maxLength={4} placeholder="4-digit PIN" value={stForm.pin} onChange={(e) => setStForm({ ...stForm, pin: e.target.value.replace(/\D/g, '') })} className="h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-sm" />
              <input type="date" value={stForm.startDate} onChange={(e) => setStForm({ ...stForm, startDate: e.target.value })} className="h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-sm" />
            </div>
            <input placeholder="Area / City" value={stForm.area} onChange={(e) => setStForm({ ...stForm, area: e.target.value })} className="w-full h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-sm" />
            <button type="submit" className="tap w-full h-11 rounded-xl nls-grad-bg text-white font-bold text-sm">
              {stForm.id ? 'Save Changes' : 'Create Student'}
            </button>
          </form>
        </div>
      )}

      {/* MODAL: Post Assignment */}
      {showAddAssignment && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-end sm:items-center justify-center p-3">
          <form onSubmit={createAssignment} className="w-full max-w-[440px] max-h-[90vh] overflow-y-auto bg-[#0B0B0D] border border-[#1F1F26] rounded-3xl p-4 space-y-2.5">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-bold">Post Assignment</h3>
              <button type="button" onClick={() => setShowAddAssignment(false)} className="w-8 h-8 rounded-full bg-[#16161E] flex items-center justify-center">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input required placeholder="Assignment Title" value={asForm.title} onChange={(e) => setAsForm({ ...asForm, title: e.target.value })} className="w-full h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-sm" />
            <textarea rows={3} required placeholder="Simple step-by-step instructions..." value={asForm.description} onChange={(e) => setAsForm({ ...asForm, description: e.target.value })} className="w-full p-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-sm resize-none" />
            <div className="space-y-1">
              <div className="text-[11px] text-[#8E8E98]">How should students complete this?</div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setAsForm((p) => ({ ...p, completionMode: 'submit' }))}
                  className={`py-2 px-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 border ${
                    asForm.completionMode === 'submit'
                      ? 'bg-[#251A3B] border-[#8B5CF6] text-white'
                      : 'bg-[#121216] border-[#1F1F26] text-[#8E8E98]'
                  }`}
                >
                  <Send className="w-3 h-3" /> Submission
                </button>
                <button
                  type="button"
                  onClick={() => setAsForm((p) => ({ ...p, completionMode: 'read_understand' }))}
                  className={`py-2 px-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 border ${
                    asForm.completionMode === 'read_understand'
                      ? 'bg-[#0E2433] border-[#38BDF8] text-[#BAE6FD]'
                      : 'bg-[#121216] border-[#1F1F26] text-[#8E8E98]'
                  }`}
                >
                  <BookOpenCheck className="w-3 h-3" /> Read & Understand
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select value={asForm.type} onChange={(e) => setAsForm({ ...asForm, type: e.target.value as AssignmentType })} className="h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-xs">
                <option value="text">Text / Photo Task</option>
                <option value="link">Website Link</option>
                <option value="pdf">PDF URL</option>
                <option value="image">Image Attachment</option>
              </select>
              <input type="datetime-local" value={asForm.dueDate} onChange={(e) => setAsForm({ ...asForm, dueDate: e.target.value })} className="h-11 px-2 rounded-xl bg-[#121216] border border-[#1F1F26] text-xs" />
            </div>
            {(asForm.type === 'link' || asForm.type === 'pdf') && (
              <input type="url" placeholder="Paste https:// link or PDF URL..." value={asForm.fileUrl} onChange={(e) => setAsForm({ ...asForm, fileUrl: e.target.value })} className="w-full h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-xs" />
            )}
            {asForm.type === 'image' && (
              <input type="file" accept="image/*" onChange={handleAssignmentImage} className="w-full text-xs text-[#A1A1AA]" />
            )}
            <div className="space-y-1">
              <div className="text-[11px] text-[#8E8E98]">Target Batches (leave empty for current filter / all)</div>
              <div className="flex flex-wrap gap-1.5">
                {db.batches.map((b) => {
                  const sel = asForm.batchIds.includes(b.id);
                  return (
                    <button
                      type="button"
                      key={b.id}
                      onClick={() =>
                        setAsForm((prev) => ({
                          ...prev,
                          batchIds: sel ? prev.batchIds.filter((x) => x !== b.id) : [...prev.batchIds, b.id],
                        }))
                      }
                      className={`px-2.5 py-1 rounded-full text-[11px] border ${
                        sel ? 'bg-[#251A3B] border-[#8B5CF6] text-white' : 'bg-[#121216] border-[#1F1F26] text-[#8E8E98]'
                      }`}
                    >
                      {b.name}
                    </button>
                  );
                })}
              </div>
            </div>
            <button type="submit" className="tap w-full h-11 rounded-xl nls-grad-bg text-white font-bold text-sm">
              Publish Assignment
            </button>
          </form>
        </div>
      )}

      {/* MODAL: Manage Holidays (All Sundays are auto-marked) */}
      {viewingAssignment && (
        <AssignmentViewerModal
          assignment={viewingAssignment}
          mode="trainer"
          darkMode={darkMode}
          trainerName={db.users.find((u) => u.id === viewingAssignment.createdBy)?.name || admin.name}
          batches={db.batches}
          targetStudents={db.users.filter(
            (u) => u.role === 'student' && (viewingAssignment.batchIds.includes('all') || viewingAssignment.batchIds.includes(u.batchId))
          )}
          allSubmissions={db.submissions}
          onOpenChatWithStudent={(studentId) => onOpenChatWith(`dm:${[admin.id, studentId].sort().join('_')}`)}
          onDeleteAssignment={(id) => {
            onDeleteAssignment(id);
            flash('Assignment deleted.');
          }}
          onClose={() => setViewingAssignment(null)}
        />
      )}

      {showHolidayModal && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="w-full max-w-[420px] max-h-[85vh] overflow-y-auto bg-[#0B0B0D] border border-[#1F1F26] rounded-3xl p-4 space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-bold">Holidays (Sundays Auto-Marked)</h3>
              <button type="button" onClick={() => setShowHolidayModal(false)} className="w-8 h-8 rounded-full bg-[#16161E] flex items-center justify-center">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={saveHoliday} className="space-y-2.5">
              <input type="date" required value={holDate} onChange={(e) => setHolDate(e.target.value)} className="w-full h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-xs" />
              <input required placeholder="Holiday Name (e.g. Republic Day, Centre Closed)" value={holTitle} onChange={(e) => setHolTitle(e.target.value)} className="w-full h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-sm" />
              <button type="submit" className="tap w-full h-11 rounded-xl nls-grad-bg text-white font-bold text-xs">
                Save Holiday
              </button>
            </form>
            {(db.holidays || []).length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-[#18181F]">
                <div className="text-[11px] font-bold text-[#8E8E98]">Custom Holidays</div>
                {(db.holidays || [])
                  .slice()
                  .sort((a, b) => a.date.localeCompare(b.date))
                  .map((h) => (
                    <div key={h.id} className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#121216] border border-[#1F1F26] text-xs">
                      <div>
                        <div className="font-bold text-[#F5F5F7]">{h.title}</div>
                        <div className="text-[10.5px] text-[#8E8E98]">{formatShortDate(h.date)}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteHoliday(h.id);
                          flash('Holiday removed.');
                        }}
                        className="tap w-7 h-7 rounded-full bg-[#1A1014] flex items-center justify-center text-[#FB7185]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: Schedule Future Test / Event / Assignment */}
      {showScheduleModal && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <form onSubmit={saveScheduledEvent} className="w-full max-w-[420px] bg-[#0B0B0D] border border-[#1F1F26] rounded-3xl p-4 space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-bold">Schedule Test / Event / Task</h3>
              <button type="button" onClick={() => setShowScheduleModal(false)} className="w-8 h-8 rounded-full bg-[#16161E] flex items-center justify-center">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(['test', 'assignment', 'event'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setEvForm((p) => ({ ...p, kind: k }))}
                  className={`py-2 rounded-xl text-xs font-bold uppercase border ${
                    evForm.kind === k ? 'bg-[#1B1A1D] border-[#8B5CF6] text-white' : 'bg-[#121216] border-[#1F1F26] text-[#8E8E98]'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
            <input required placeholder="Title (e.g. Module 3 Practical Test)" value={evForm.title} onChange={(e) => setEvForm((p) => ({ ...p, title: e.target.value }))} className="w-full h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-sm" />
            <div className="grid grid-cols-2 gap-2">
              <input type="date" required value={evForm.date} onChange={(e) => setEvForm((p) => ({ ...p, date: e.target.value }))} className="h-10 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-xs" />
              <input type="time" value={evForm.time} onChange={(e) => setEvForm((p) => ({ ...p, time: e.target.value }))} className="h-10 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-xs" />
            </div>
            <textarea rows={2} placeholder="Details / syllabus / instructions..." value={evForm.description} onChange={(e) => setEvForm((p) => ({ ...p, description: e.target.value }))} className="w-full p-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-xs resize-none" />
            <div className="flex flex-wrap gap-1.5">
              {db.batches.map((b) => {
                const sel = evForm.batchIds.includes(b.id);
                return (
                  <button
                    type="button"
                    key={b.id}
                    onClick={() =>
                      setEvForm((p) => ({
                        ...p,
                        batchIds: sel ? p.batchIds.filter((x) => x !== b.id) : [...p.batchIds, b.id],
                      }))
                    }
                    className={`px-2.5 py-1 rounded-full text-[11px] border ${
                      sel ? 'bg-[#251A3B] border-[#8B5CF6] text-white' : 'bg-[#121216] border-[#1F1F26] text-[#8E8E98]'
                    }`}
                  >
                    {b.name}
                  </button>
                );
              })}
            </div>
            <button type="submit" className="tap w-full h-11 rounded-xl nls-grad-bg text-white font-bold text-sm">
              Publish to Upcoming Schedule
            </button>
          </form>
        </div>
      )}

      {/* MODAL: Broadcast */}
      {showBroadcast && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <form onSubmit={sendBroadcast} className="w-full max-w-[420px] bg-[#0B0B0D] border border-[#1F1F26] rounded-3xl p-4 space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-bold">Send Batch Broadcast</h3>
              <button type="button" onClick={() => setShowBroadcast(false)} className="w-8 h-8 rounded-full bg-[#16161E] flex items-center justify-center">
                <X className="w-4 h-4" />
              </button>
            </div>
            <select value={bcBatchId} onChange={(e) => setBcBatchId(e.target.value)} className="w-full h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-sm">
              <option value="all">All Batches</option>
              {db.batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <input placeholder="Notice Title" value={bcTitle} onChange={(e) => setBcTitle(e.target.value)} className="w-full h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-sm" />
            <textarea required rows={3} placeholder="Message to students..." value={bcBody} onChange={(e) => setBcBody(e.target.value)} className="w-full p-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-sm resize-none" />
            <button type="submit" className="tap w-full h-11 rounded-xl nls-grad-bg text-white font-bold text-sm">
              Send Broadcast
            </button>
          </form>
        </div>
      )}

      {/* MODAL: Review Submission */}
      {reviewingSub && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-end sm:items-center justify-center p-3">
          <div className="w-full max-w-[420px] bg-[#0B0B0D] border border-[#1F1F26] rounded-3xl p-4 space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-bold">Review Submission</h3>
              <button type="button" onClick={() => setReviewingSub(null)} className="w-8 h-8 rounded-full bg-[#16161E] flex items-center justify-center">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-[11px] text-[#8E8E98] mb-1">Boost Skill</label>
              <select value={revSkillId} onChange={(e) => setRevSkillId(e.target.value)} className="w-full h-10 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-xs">
                {db.skills
                  .filter((sk) => sk.studentId === reviewingSub.studentId)
                  .map((sk) => (
                    <option key={sk.id} value={sk.id}>
                      {sk.skillName} (Now: {sk.currentPct}%)
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-[#8E8E98] mb-1">Skill Boost % (+{revBoost}%)</label>
              <input type="range" min={0} max={15} value={revBoost} onChange={(e) => setRevBoost(Number(e.target.value))} className="w-full accent-[#8B5CF6]" />
            </div>
            <textarea rows={2} placeholder="Encouraging trainer note..." value={revNote} onChange={(e) => setRevNote(e.target.value)} className="w-full p-2.5 rounded-xl bg-[#121216] border border-[#1F1F26] text-xs resize-none" />
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => submitReview('retry')} className="tap h-11 rounded-xl bg-[#2C0F16] border border-[#EF4444]/50 text-[#FDA4AF] text-xs font-bold">
                Needs Retry
              </button>
              <button type="button" onClick={() => submitReview('checked')} className="tap h-11 rounded-xl nls-grad-bg text-white text-xs font-bold">
                Approve (+{revBoost}%)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Student Full Profile Drill-down */}
      {selectedStudent && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-end sm:items-center justify-center p-3">
          <div className="w-full max-w-[440px] max-h-[85vh] overflow-y-auto bg-[#0B0B0D] border border-[#1F1F26] rounded-3xl p-4 space-y-3">
            <div className="flex justify-between items-center">
              <div>
                <h3 className="text-base font-bold">{selectedStudent.name}</h3>
                <p className="text-[11px] text-[#8E8E98]">{selectedStudent.rollNo} • {selectedStudent.phone}</p>
              </div>
              <button type="button" onClick={() => setSelectedStudent(null)} className="w-8 h-8 rounded-full bg-[#16161E] flex items-center justify-center">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-[#A78BFA]">Skill Upgrades (Day 1 → Today)</div>
              {db.skills
                .filter((sk) => sk.studentId === selectedStudent.id)
                .map((sk) => (
                  <div key={sk.id} className="flex items-center justify-between text-xs p-2 rounded-xl bg-[#121216] border border-[#1F1F26]">
                    <span>{sk.skillName}</span>
                    <span className="text-[#34D399] font-bold">
                      {sk.day1Pct}% → {sk.currentPct}% (+{sk.currentPct - sk.day1Pct}%)
                    </span>
                  </div>
                ))}
            </div>
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-[#38BDF8]">Recent EOD Feedback</div>
              {db.dailyFeedback
                .filter((f) => f.studentId === selectedStudent.id)
                .slice(0, 3)
                .map((f) => (
                  <div key={f.id} className="text-xs p-2.5 rounded-xl bg-[#121216] border border-[#1F1F26]">
                    <div className="font-semibold">{formatShortDate(f.date)}</div>
                    <div className="text-[#A1A1AA] mt-0.5">{f.learned}</div>
                    {f.difficulties && <div className="text-[#FBBF24] mt-0.5">Difficulty: {f.difficulties}</div>}
                  </div>
                ))}
            </div>
            {(() => {
              const studentNotes = (db.notebookNotes || [])
                .filter((n) => n.studentId === selectedStudent.id && (n.rawText || '').trim())
                .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
              const nbStats = computeNotebookStats(studentNotes);
              return (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-bold text-[#D97757]">Voice Notebook & English Practice</div>
                    {nbStats.avgAccuracy !== null && (
                      <span className="text-[10.5px] font-bold text-[#34D399]">
                        {nbStats.avgAccuracy}% avg accuracy
                      </span>
                    )}
                  </div>
                  {studentNotes.length === 0 ? (
                    <div className="text-[11px] text-[#8E8E98] p-2.5 rounded-xl bg-[#121216] border border-[#1F1F26]">
                      No voice/typed notebook entries yet.
                    </div>
                  ) : (
                    <>
                      <div className="text-[11px] text-[#A1A1AA]">
                        {nbStats.noteCount} note{nbStats.noteCount === 1 ? '' : 's'} • {nbStats.totalWords} words •{' '}
                        {nbStats.checkedCount} checked ({nbStats.totalMistakes} mistake{nbStats.totalMistakes === 1 ? '' : 's'})
                      </div>
                      {studentNotes.slice(0, 3).map((n) => (
                        <div key={n.id} className="text-xs p-2.5 rounded-xl bg-[#121216] border border-[#1F1F26] space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold truncate">{n.title}</span>
                            <span className="text-[10px] text-[#8E8E98] shrink-0">{formatShortDate(n.updatedAt)}</span>
                          </div>
                          <div className="text-[11px] text-[#A1A1AA] line-clamp-2">{n.rawText}</div>
                          {n.analysis && (
                            <div className="text-[10.5px] text-[#FBBF24]">
                              {n.analysis.mistakeCount} mistake{n.analysis.mistakeCount === 1 ? '' : 's'}
                              {typeof n.analysis.accuracyPct === 'number' ? ` • ${n.analysis.accuracyPct}% accuracy` : ''}
                            </div>
                          )}
                        </div>
                      ))}
                    </>
                  )}
                </div>
              );
            })()}
            <button
              type="button"
              onClick={() => {
                setCvStudent(selectedStudent);
                setSelectedStudent(null);
              }}
              className="tap w-full h-11 rounded-xl nls-grad-bg text-white text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <FileBadge2 className="w-4 h-4" /> Preview & Download CV PDF
            </button>
          </div>
        </div>
      )}

      {cvStudent && (
        <CvModal
          open={Boolean(cvStudent)}
          student={cvStudent}
          batch={db.batches.find((b) => b.id === cvStudent.batchId)}
          trainerName={admin.name}
          instituteName={db.settings.instituteName}
          attendance={db.attendance}
          skills={db.skills}
          assignments={db.assignments}
          submissions={db.submissions}
          onClose={() => setCvStudent(null)}
        />
      )}

      <AttendanceScannerModal
        open={showScanner}
        batches={db.batches}
        students={db.users.filter((u) => u.role === 'student')}
        geminiApiKey={db.settings.geminiApiKey}
        onClose={() => setShowScanner(false)}
        onApplyAttendance={applyScannedAttendance}
      />
    </div>
  );
}
