import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  FileText,
  ExternalLink,
  CheckCircle2,
  BookOpenCheck,
  Clock,
  Send,
  Trash2,
  ZoomIn,
  ZoomOut,
  Users,
  MessageCircle,
  ChevronRight,
  Maximize2,
} from 'lucide-react';
import { Assignment, Batch, Submission, User } from '../types';
import { formatShortDate, formatShortTime, haptic, isDueToday } from '../lib/utils';
import { MediaImg } from './MediaImg';

/** Convert Google Drive share/view URLs into embeddable /preview iframe URLs */
export function toEmbeddablePdfUrl(rawUrl: string): string {
  const url = (rawUrl || '').trim();
  if (!url) return '';
  if (url.startsWith('data:application/pdf')) return url;

  const fileIdMatch =
    url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/) ||
    url.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/) ||
    url.match(/drive\.google\.com\/uc\?(?:.*&)?id=([a-zA-Z0-9_-]+)/);
  if (fileIdMatch?.[1]) {
    return `https://drive.google.com/file/d/${fileIdMatch[1]}/preview`;
  }
  return url;
}

function isDriveUrl(url: string): boolean {
  return /drive\.google\.com/i.test(url || '');
}

export function AssignmentViewerModal({
  assignment,
  mode,
  darkMode = false,
  trainerName,
  batches = [],
  // Student mode props
  studentSubmission,
  onMarkReadUnderstood,
  onOpenSubmitFor,
  // Trainer mode props
  targetStudents = [],
  allSubmissions = [],
  onOpenChatWithStudent,
  onDeleteAssignment,
  onClose,
}: {
  assignment: Assignment;
  mode: 'student' | 'trainer';
  darkMode?: boolean;
  trainerName?: string;
  batches?: Batch[];
  studentSubmission?: Submission;
  onMarkReadUnderstood?: (assignment: Assignment, understood: boolean) => void;
  onOpenSubmitFor?: (assignmentId: string) => void;
  targetStudents?: User[];
  allSubmissions?: Submission[];
  onOpenChatWithStudent?: (studentId: string) => void;
  onDeleteAssignment?: (assignmentId: string) => void;
  onClose: () => void;
}) {
  const [zoomed, setZoomed] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showExternalFallback, setShowExternalFallback] = useState(false);
  const [trainerFilter, setTrainerFilter] = useState<'all' | 'done' | 'pending'>('all');

  const isReadMode = assignment.completionMode === 'read_understand';
  const dueToday = isDueToday(assignment.dueDate);
  const isRead = Boolean(studentSubmission?.readCompletedAt || (isReadMode && studentSubmission?.status === 'checked'));
  const isUnderstood = Boolean(studentSubmission?.understood);

  const embedUrl = useMemo(
    () => (assignment.type === 'pdf' && assignment.fileUrl ? toEmbeddablePdfUrl(assignment.fileUrl) : ''),
    [assignment.type, assignment.fileUrl]
  );

  // Use Google Docs Viewer proxy option for non-Drive external PDFs on Android WebViews if needed
  const viewerIframeUrl = useMemo(() => {
    if (!embedUrl) return '';
    if (showExternalFallback && !isDriveUrl(embedUrl) && !embedUrl.startsWith('data:')) {
      return `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(assignment.fileUrl || embedUrl)}`;
    }
    return embedUrl;
  }, [embedUrl, showExternalFallback, assignment.fileUrl]);

  const batchNames = assignment.batchIds
    .map((id) => (id === 'all' ? 'All Batches' : batches.find((b) => b.id === id)?.name || id))
    .join(', ');

  // Trainer analytics for this assignment
  const subsForTask = useMemo(
    () => allSubmissions.filter((s) => s.assignmentId === assignment.id),
    [allSubmissions, assignment.id]
  );
  const doneStudents = useMemo(
    () =>
      targetStudents.filter((st) =>
        subsForTask.some((s) => s.studentId === st.id && s.status !== 'retry')
      ),
    [targetStudents, subsForTask]
  );
  const readCount = useMemo(
    () => subsForTask.filter((s) => Boolean(s.readCompletedAt) || (isReadMode && s.status === 'checked')).length,
    [subsForTask, isReadMode]
  );
  const understoodCount = useMemo(
    () => subsForTask.filter((s) => Boolean(s.understood)).length,
    [subsForTask]
  );
  const pendingStudents = useMemo(
    () =>
      targetStudents.filter(
        (st) => !subsForTask.some((s) => s.studentId === st.id && s.status !== 'retry')
      ),
    [targetStudents, subsForTask]
  );

  const visibleStudents =
    trainerFilter === 'done'
      ? doneStudents
      : trainerFilter === 'pending'
      ? pendingStudents
      : targetStudents;

  const hasMedia = Boolean(assignment.fileUrl && (assignment.type === 'pdf' || assignment.type === 'image'));

  return createPortal(
    <div
      className={`fixed inset-0 z-[75] h-[100dvh] flex flex-col nls-fade-in ${
        darkMode ? 'nls-dark-shell bg-[#000000] text-[#F5F5F7]' : 'nls-light-shell bg-[#FFFFFF] text-[#1B1A1D]'
      }`}
    >
      {/* Fullscreen Top Header */}
      <header
        className={`safe-top shrink-0 px-4 pb-3 flex items-start justify-between gap-3 border-b ${
          darkMode ? 'bg-[#08080B] border-[#1F1F26]' : 'bg-[#FFFFFF] border-[#ECECEF]'
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 flex-wrap mb-1">
            {isReadMode ? (
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-bold uppercase tracking-wide ${
                  darkMode ? 'bg-[#0E2433] text-[#38BDF8]' : 'bg-[#EAF6FD] text-[#0369A1]'
                }`}
              >
                <BookOpenCheck className="w-3 h-3" /> Read & Understand
              </span>
            ) : (
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-bold uppercase tracking-wide ${
                  darkMode ? 'bg-[#1D152C] text-[#C4B5FD]' : 'bg-[#F4F4F6] text-[#1B1A1D]'
                }`}
              >
                <Maximize2 className="w-2.5 h-2.5" /> {assignment.type}
              </span>
            )}
            <span className={`text-[10.5px] flex items-center gap-1 ${darkMode ? 'text-[#8E8E98]' : 'text-[#6D6B72]'}`}>
              <Clock className="w-3 h-3" />
              {dueToday ? 'Due Today' : formatShortDate(assignment.dueDate)} • {formatShortTime(assignment.dueDate)}
            </span>
          </div>
          <h2 className="text-[16px] font-bold leading-snug tracking-[-0.02em] line-clamp-2">
            {assignment.title}
          </h2>
          <div className={`text-[10.5px] mt-0.5 truncate ${darkMode ? 'text-[#8E8E98]' : 'text-[#6D6B72]'}`}>
            {trainerName ? `${trainerName} • ` : ''}
            {batchNames}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
          {mode === 'trainer' && onDeleteAssignment && (
            confirmDelete ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    haptic(14);
                    onDeleteAssignment(assignment.id);
                    onClose();
                  }}
                  className="tap px-2.5 h-9 rounded-full bg-[#EF4444] text-white text-[11px] font-bold"
                >
                  Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className={`px-2 h-9 text-[11px] font-semibold ${darkMode ? 'text-[#8E8E98]' : 'text-[#6D6B72]'}`}
                >
                  No
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className={`tap w-9 h-9 rounded-full flex items-center justify-center ${
                  darkMode ? 'bg-[#1A1014] border border-[#442029] text-[#FB7185]' : 'bg-[#FFF1F2] text-[#E11D48]'
                }`}
                aria-label="Delete assignment"
                title="Delete Assignment"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )
          )}
          <button
            type="button"
            onClick={() => {
              haptic(8);
              onClose();
            }}
            className={`tap w-9 h-9 rounded-full flex items-center justify-center ${
              darkMode ? 'bg-[#16161E] border border-[#2A2A36] text-[#F5F5F7]' : 'bg-[#F4F4F6] text-[#1B1A1D]'
            }`}
            aria-label="Close fullscreen view"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Scrollable Content Area */}
      <div className="flex-1 overflow-y-auto flex flex-col">
        {/* Instructions Card */}
        {assignment.description && (
          <div className={`px-4 py-3 border-b ${darkMode ? 'border-[#16161E]' : 'border-[#F0F0F3]'}`}>
            <p className={`text-[13.5px] leading-relaxed whitespace-pre-wrap ${darkMode ? 'text-[#D4D4DB]' : 'text-[#2B2A2F]'}`}>
              {assignment.description}
            </p>
          </div>
        )}

        {/* Website Link Card */}
        {assignment.type === 'link' && assignment.fileUrl && (
          <div className="p-4">
            <a
              href={assignment.fileUrl}
              target="_blank"
              rel="noreferrer"
              className={`tap flex items-center justify-between gap-3 p-4 rounded-2xl border ${
                darkMode ? 'bg-[#0E1722] border-[#38BDF8]/40 text-[#BAE6FD]' : 'bg-[#F0F9FF] border-[#BAE6FD] text-[#0369A1]'
              }`}
            >
              <div className="min-w-0 flex items-center gap-3">
                <span className="w-10 h-10 rounded-xl bg-[#38BDF8]/20 flex items-center justify-center shrink-0">
                  <ExternalLink className="w-5 h-5 text-[#38BDF8]" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-bold">Open Study Link</div>
                  <div className="text-[11px] opacity-80 truncate">{assignment.fileUrl}</div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 shrink-0" />
            </a>
          </div>
        )}

        {/* Fullscreen PDF Viewer */}
        {assignment.type === 'pdf' && assignment.fileUrl && (
          <div className="flex-1 flex flex-col min-h-[58vh]">
            <div
              className={`px-4 py-2 flex items-center justify-between gap-2 text-[11px] border-b ${
                darkMode ? 'bg-[#0D0D12] border-[#1F1F26] text-[#A1A1AA]' : 'bg-[#F8F8FA] border-[#ECECEF] text-[#6D6B72]'
              }`}
            >
              <span className="flex items-center gap-1.5 font-semibold">
                <FileText className="w-3.5 h-3.5 text-[#D97757]" />
                Fullscreen PDF Viewer
              </span>
              <div className="flex items-center gap-2">
                {!isDriveUrl(assignment.fileUrl) && !assignment.fileUrl.startsWith('data:') && (
                  <button
                    type="button"
                    onClick={() => setShowExternalFallback((v) => !v)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold ${
                      darkMode ? 'bg-[#191923] text-[#C4B5FD]' : 'bg-white text-[#1B1A1D] border border-[#E5E5EA]'
                    }`}
                  >
                    {showExternalFallback ? 'Direct View' : 'Alt Viewer'}
                  </button>
                )}
                <a
                  href={assignment.fileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#D97757] text-white text-[10px] font-bold"
                >
                  <ExternalLink className="w-3 h-3" /> Open Outside
                </a>
              </div>
            </div>
            <iframe
              src={viewerIframeUrl}
              title={assignment.title}
              className="w-full flex-1 min-h-[55vh] bg-white border-0"
              allow="autoplay; fullscreen"
            />
          </div>
        )}

        {/* Fullscreen Zoomable Image Viewer */}
        {assignment.type === 'image' && assignment.fileUrl && (
          <div className="flex-1 flex flex-col bg-[#000000] min-h-[50vh]">
            <div className="px-4 py-2 flex items-center justify-between bg-[#0B0B0D] border-b border-[#1F1F26] text-[11px] text-[#A1A1AA]">
              <span>Tap photo to zoom in / out</span>
              <button
                type="button"
                onClick={() => setZoomed((z) => !z)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1A1A24] text-white text-[10.5px] font-bold"
              >
                {zoomed ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
                {zoomed ? 'Fit' : 'Zoom'}
              </button>
            </div>
            <div
              className={`flex-1 flex items-center justify-center p-2 ${
                zoomed ? 'overflow-auto' : 'overflow-hidden'
              }`}
            >
              <MediaImg
                src={assignment.fileUrl}
                alt={assignment.title}
                onClick={() => setZoomed((z) => !z)}
                className={
                  zoomed
                    ? 'max-w-none w-[175%] h-auto rounded-xl cursor-zoom-out'
                    : 'max-w-full max-h-[65vh] object-contain rounded-xl cursor-zoom-in'
                }
              />
            </div>
          </div>
        )}

        {/* Student Trainer Note Display */}
        {mode === 'student' && studentSubmission?.trainerNote && (
          <div className="p-4">
            <div
              className={`p-3.5 rounded-2xl text-xs ${
                darkMode ? 'bg-[#121218] border border-[#252532] text-[#F5F5F7]' : 'bg-[#F4F4F6] text-[#1B1A1D]'
              }`}
            >
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#D97757] mb-1">Trainer Feedback</div>
              <p className="leading-relaxed">{studentSubmission.trainerNote}</p>
            </div>
          </div>
        )}

        {/* Trainer Analytics & Student Tracker */}
        {mode === 'trainer' && (
          <div className={`p-4 space-y-3 ${hasMedia ? 'border-t' : ''} ${darkMode ? 'border-[#1F1F26]' : 'border-[#ECECEF]'}`}>
            <div className="grid grid-cols-3 gap-2">
              <div className={`p-3 rounded-2xl text-center ${darkMode ? 'bg-[#0B0B0D] border border-[#1F1F26]' : 'bg-[#F4F4F6]'}`}>
                <div className="text-lg font-extrabold text-[#10B981]">
                  {isReadMode ? readCount : doneStudents.length}
                </div>
                <div className={`text-[10px] font-semibold ${darkMode ? 'text-[#8E8E98]' : 'text-[#6D6B72]'}`}>
                  {isReadMode ? 'Read' : 'Submitted'}
                </div>
              </div>
              <div className={`p-3 rounded-2xl text-center ${darkMode ? 'bg-[#0B0B0D] border border-[#1F1F26]' : 'bg-[#F4F4F6]'}`}>
                <div className="text-lg font-extrabold text-[#38BDF8]">
                  {isReadMode ? understoodCount : subsForTask.filter((s) => s.status === 'checked').length}
                </div>
                <div className={`text-[10px] font-semibold ${darkMode ? 'text-[#8E8E98]' : 'text-[#6D6B72]'}`}>
                  {isReadMode ? 'Understood' : 'Checked'}
                </div>
              </div>
              <div className={`p-3 rounded-2xl text-center ${darkMode ? 'bg-[#0B0B0D] border border-[#1F1F26]' : 'bg-[#F4F4F6]'}`}>
                <div className="text-lg font-extrabold text-[#F59E0B]">{pendingStudents.length}</div>
                <div className={`text-[10px] font-semibold ${darkMode ? 'text-[#8E8E98]' : 'text-[#6D6B72]'}`}>
                  Pending
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <Users className="w-3.5 h-3.5 text-[#D97757]" />
                Students ({visibleStudents.length})
              </div>
              <div className="flex gap-1">
                {(['all', 'pending', 'done'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setTrainerFilter(f)}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                      trainerFilter === f
                        ? darkMode
                          ? 'bg-[#F5F5F7] text-[#000000]'
                          : 'bg-[#1B1A1D] text-white'
                        : darkMode
                        ? 'bg-[#14141C] text-[#8E8E98]'
                        : 'bg-[#F4F4F6] text-[#6D6B72]'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 pb-4">
              {visibleStudents.length === 0 ? (
                <div className={`p-6 rounded-2xl text-center text-xs ${darkMode ? 'bg-[#0B0B0D] text-[#8E8E98]' : 'bg-[#F4F4F6] text-[#6D6B72]'}`}>
                  No students in this filter.
                </div>
              ) : (
                visibleStudents.map((st) => {
                  const sub = subsForTask.find((s) => s.studentId === st.id);
                  const stBatch = batches.find((b) => b.id === st.batchId)?.name || '';
                  const badge = sub?.understood
                    ? { text: 'Understood ✓', cls: darkMode ? 'bg-[#082B1E] text-[#34D399]' : 'bg-[#E9F9F0] text-[#15803D]' }
                    : sub?.readCompletedAt
                    ? { text: 'Read ✓', cls: darkMode ? 'bg-[#0E2433] text-[#38BDF8]' : 'bg-[#EAF6FD] text-[#0369A1]' }
                    : sub?.status === 'checked'
                    ? { text: 'Checked ✓', cls: darkMode ? 'bg-[#082B1E] text-[#34D399]' : 'bg-[#E9F9F0] text-[#15803D]' }
                    : sub?.status === 'retry'
                    ? { text: 'Retry', cls: darkMode ? 'bg-[#2C140F] text-[#FB923C]' : 'bg-[#FFF6F1] text-[#B4441C]' }
                    : sub
                    ? { text: 'Submitted', cls: darkMode ? 'bg-[#1D152C] text-[#C4B5FD]' : 'bg-[#F3EEFF] text-[#6D28D9]' }
                    : { text: 'Pending', cls: darkMode ? 'bg-[#2C0F16] text-[#FB7185]' : 'bg-[#FFF1F2] text-[#BE123C]' };

                  return (
                    <div
                      key={st.id}
                      className={`p-3 rounded-2xl border flex items-center justify-between gap-2 ${
                        darkMode ? 'bg-[#0B0B0D] border-[#1F1F26]' : 'bg-[#FFFFFF] border-[#ECECEF]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-bold truncate">{st.name}</div>
                        <div className={`text-[10.5px] truncate ${darkMode ? 'text-[#8E8E98]' : 'text-[#6D6B72]'}`}>
                          {stBatch} • {st.rollNo}
                          {sub?.readCompletedAt ? ` • ${formatShortDate(sub.readCompletedAt)}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold ${badge.cls}`}>
                          {badge.text}
                        </span>
                        {onOpenChatWithStudent && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenChatWithStudent(st.id);
                            }}
                            className={`tap w-7 h-7 rounded-full flex items-center justify-center ${
                              darkMode ? 'bg-[#12202E] text-[#38BDF8]' : 'bg-[#EAF6FD] text-[#0369A1]'
                            }`}
                            aria-label={`Chat with ${st.name}`}
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Action Bar for Students */}
      {mode === 'student' && (
        <footer
          className={`safe-bottom shrink-0 px-4 pt-3 pb-3 border-t ${
            darkMode ? 'bg-[#08080B] border-[#1F1F26]' : 'bg-[#FFFFFF] border-[#ECECEF]'
          }`}
        >
          {isReadMode ? (
            <div className="space-y-2">
              {isUnderstood && (
                <div
                  className={`text-center text-[11px] font-bold py-1.5 rounded-xl flex items-center justify-center gap-1.5 ${
                    darkMode ? 'bg-[#082B1E] text-[#34D399]' : 'bg-[#E9F9F0] text-[#15803D]'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Marked as Read & Fully Understood!
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    haptic(12);
                    onMarkReadUnderstood?.(assignment, false);
                  }}
                  className={`tap h-12 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 border ${
                    isRead
                      ? darkMode
                        ? 'bg-[#0E2433] border-[#38BDF8]/60 text-[#38BDF8]'
                        : 'bg-[#EAF6FD] border-[#7DD3FC] text-[#0369A1]'
                      : darkMode
                      ? 'bg-[#14141C] border-[#2A2A36] text-[#F5F5F7]'
                      : 'bg-[#F4F4F6] border-[#E4E4E7] text-[#1B1A1D]'
                  }`}
                >
                  <BookOpenCheck className="w-4 h-4" />
                  {isRead ? 'Read ✓' : 'Mark as Read'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    haptic(16);
                    onMarkReadUnderstood?.(assignment, true);
                  }}
                  className={`tap h-12 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 ${
                    isUnderstood
                      ? 'bg-[#15803D] text-white'
                      : darkMode
                      ? 'bg-[#F5F5F7] text-[#000000]'
                      : 'bg-[#1B1A1D] text-white'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {isUnderstood ? 'Understood ✓' : 'Fully Understood'}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                haptic(14);
                onClose();
                onOpenSubmitFor?.(assignment.id);
              }}
              className={`tap w-full h-12 rounded-2xl text-sm font-bold flex items-center justify-center gap-2 ${
                darkMode ? 'bg-[#F5F5F7] text-[#000000]' : 'bg-[#1B1A1D] text-white'
              }`}
            >
              <Send className="w-4 h-4" />
              {studentSubmission?.status === 'retry'
                ? 'Retry Submission'
                : studentSubmission
                ? 'Update Submission'
                : 'Open & Submit Work'}
            </button>
          )}
        </footer>
      )}
    </div>,
    document.body
  );
}
