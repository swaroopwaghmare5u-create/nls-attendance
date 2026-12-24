import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Image as ImageIcon,
  FileText,
  Mic,
  MicOff,
  CheckCircle2,
  Send,
  X,
  Sparkles,
} from 'lucide-react';
import { Assignment, GpsMeta, Submission, User } from '../types';
import { compressImage, fileToDataUrl, haptic, uid } from '../lib/utils';
import { DictationSession, startSpeechDictation } from '../lib/speech';
import { saveMediaBlob } from '../lib/db';
import { polishEnglishText } from '../lib/aiScanner';
import { MediaImg } from './MediaImg';

export function SubmitHub({
  user,
  assignments,
  submissions,
  initialAssignmentId,
  attachedCameraPhoto,
  onClearAttachedCamera,
  onOpenCameraForAssignment,
  onSubmitWork,
}: {
  user: User;
  assignments: Assignment[];
  submissions: Submission[];
  initialAssignmentId?: string;
  attachedCameraPhoto?: { dataUrl: string; gpsMeta: GpsMeta } | null;
  onClearAttachedCamera: () => void;
  onOpenCameraForAssignment: (assignmentId: string) => void;
  onSubmitWork: (sub: Submission) => void;
}) {
  const batchAssignments = assignments.filter(
    (a) => a.batchIds.includes(user.batchId) || a.batchIds.includes('all')
  );

  const [assignmentId, setAssignmentId] = useState(
    initialAssignmentId || batchAssignments[0]?.id || ''
  );
  const [textAnswer, setTextAnswer] = useState('');
  const [mediaUrl, setMediaUrl] = useState<string | undefined>();
  const [mediaName, setMediaName] = useState<string | undefined>();
  const [mediaType, setMediaType] = useState<'image' | 'pdf' | undefined>();
  const [gpsMeta, setGpsMeta] = useState<GpsMeta | undefined>();
  const [sizeInfo, setSizeInfo] = useState<string>('');
  const [listening, setListening] = useState(false);
  const [polishing, setPolishing] = useState(false);
  const [polishTip, setPolishTip] = useState('');
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState(false);

  const imgInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<DictationSession | null>(null);

  useEffect(() => {
    if (initialAssignmentId) setAssignmentId(initialAssignmentId);
  }, [initialAssignmentId]);

  useEffect(() => {
    if (attachedCameraPhoto) {
      setMediaUrl(attachedCameraPhoto.dataUrl);
      setMediaName('GPS_Photo.jpg');
      setMediaType('image');
      setGpsMeta(attachedCameraPhoto.gpsMeta);
      const kb = Math.round((attachedCameraPhoto.dataUrl.length * 0.75) / 1024);
      setSizeInfo(`GPS watermarked • ${kb} KB`);
      onClearAttachedCamera();
    }
  }, [attachedCameraPhoto, onClearAttachedCamera]);

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const compressed = await compressImage(file, 1080, 190);
      setMediaUrl(compressed.dataUrl);
      setMediaName(file.name);
      setMediaType('image');
      setSizeInfo(`Compressed: ${compressed.sizeKB} KB (${compressed.width}×${compressed.height})`);
      setGpsMeta(undefined);
    } catch {
      setToast('Could not read image. Try another photo.');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handlePdfPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setToast('Please choose a PDF smaller than 4 MB.');
      return;
    }
    setBusy(true);
    try {
      const url = await fileToDataUrl(file);
      setMediaUrl(url);
      setMediaName(file.name);
      setMediaType('pdf');
      setSizeInfo(`${Math.round(file.size / 1024)} KB PDF ready`);
      setGpsMeta(undefined);
    } catch {
      setToast('Could not read PDF file.');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const toggleVoiceToText = async () => {
    if (listening) {
      await recognitionRef.current?.stop();
      recognitionRef.current = null;
      setListening(false);
      return;
    }
    haptic(14);
    const session = await startSpeechDictation({
      lang: 'en-IN',
      onFinal: (spoken) => {
        if (spoken.trim()) {
          setTextAnswer((prev) => (prev ? `${prev.trim()} ${spoken.trim()}` : spoken.trim()));
        }
      },
      onListeningChange: (active) => {
        setListening(active);
        if (!active) recognitionRef.current = null;
      },
      onError: (msg) => {
        setToast(msg);
        setTimeout(() => setToast(''), 4000);
      },
    });
    if (session) recognitionRef.current = session;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignmentId) {
      setToast('Please select an assignment first.');
      return;
    }
    if (!textAnswer.trim() && !mediaUrl) {
      setToast('Add a photo, PDF, or typed/spoken answer first.');
      return;
    }
    setBusy(true);
    try {
      let storedMedia = mediaUrl;
      if (mediaUrl && mediaUrl.startsWith('data:')) {
        storedMedia = await saveMediaBlob(`sub_${uid('m')}`, mediaUrl);
      }
      const existing = submissions.find((s) => s.assignmentId === assignmentId && s.studentId === user.id);
      const sub: Submission = {
        id: existing ? existing.id : uid('sub'),
        assignmentId,
        studentId: user.id,
        textAnswer: textAnswer.trim() || undefined,
        mediaUrl: storedMedia,
        mediaName,
        mediaType,
        gpsMeta,
        status: 'pending',
        submittedAt: new Date().toISOString(),
      };
      onSubmitWork(sub);
      haptic(20);
      setTextAnswer('');
      setMediaUrl(undefined);
      setMediaName(undefined);
      setMediaType(undefined);
      setGpsMeta(undefined);
      setSizeInfo('');
      setToast('Work submitted! Your trainer will check it soon.');
      setTimeout(() => setToast(''), 3500);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="px-4 pt-2 pb-28 space-y-4 nls-fade-in">
      <div>
        <h2 className="text-lg font-bold">Submit Work</h2>
        <p className="text-xs text-[#8E8E98]">Fast submission via GPS Photo, Gallery, PDF, or Voice-to-Text</p>
      </div>

      {toast && (
        <div className="flex items-center gap-2 p-3 rounded-2xl bg-[#081F17] border border-[#10B981]/40 text-xs font-medium text-[#6EE7B7]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="bg-[#0B0B0D] border border-[#1F1F26] rounded-3xl p-4">
          <label className="block text-xs font-medium text-[#8E8E98] mb-2">1. Choose Assignment</label>
          <select
            value={assignmentId}
            onChange={(e) => setAssignmentId(e.target.value)}
            className="w-full h-12 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-sm text-[#F5F5F7] focus:outline-none focus:border-[#8B5CF6]"
          >
            {batchAssignments.map((a) => (
              <option key={a.id} value={a.id}>
                {a.title}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => {
              haptic(10);
              onOpenCameraForAssignment(assignmentId);
            }}
            className="tap flex flex-col items-center justify-center py-4 px-2 rounded-2xl bg-[#0B0B0D] border border-[#1F1F26] hover:border-[#8B5CF6]"
          >
            <span className="w-10 h-10 rounded-xl nls-grad-bg flex items-center justify-center mb-1.5">
              <Camera className="w-5 h-5 text-white" />
            </span>
            <span className="text-[11px] font-semibold">GPS Photo</span>
          </button>

          <button
            type="button"
            onClick={() => imgInputRef.current?.click()}
            className="tap flex flex-col items-center justify-center py-4 px-2 rounded-2xl bg-[#0B0B0D] border border-[#1F1F26] hover:border-[#38BDF8]"
          >
            <span className="w-10 h-10 rounded-xl bg-[#132234] flex items-center justify-center mb-1.5">
              <ImageIcon className="w-5 h-5 text-[#38BDF8]" />
            </span>
            <span className="text-[11px] font-semibold">Gallery</span>
          </button>

          <button
            type="button"
            onClick={() => pdfInputRef.current?.click()}
            className="tap flex flex-col items-center justify-center py-4 px-2 rounded-2xl bg-[#0B0B0D] border border-[#1F1F26] hover:border-[#EC4899]"
          >
            <span className="w-10 h-10 rounded-xl bg-[#2A1322] flex items-center justify-center mb-1.5">
              <FileText className="w-5 h-5 text-[#F472B6]" />
            </span>
            <span className="text-[11px] font-semibold">PDF File</span>
          </button>
        </div>

        <input ref={imgInputRef} type="file" accept="image/*" className="hidden" onChange={handleImagePick} />
        <input ref={pdfInputRef} type="file" accept="application/pdf" className="hidden" onChange={handlePdfPick} />

        {mediaUrl && (
          <div className="relative bg-[#0B0B0D] border border-[#1F1F26] rounded-3xl p-3">
            <button
              type="button"
              onClick={() => {
                setMediaUrl(undefined);
                setMediaName(undefined);
                setMediaType(undefined);
                setGpsMeta(undefined);
                setSizeInfo('');
              }}
              className="tap absolute top-2 right-2 z-10 w-8 h-8 rounded-full bg-black/80 border border-[#2A2A35] flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
            {mediaType === 'image' ? (
              <MediaImg src={mediaUrl} alt="Attachment preview" className="w-full max-h-64 object-contain rounded-2xl" />
            ) : (
              <div className="flex items-center gap-3 p-3">
                <FileText className="w-9 h-9 text-[#F472B6] shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{mediaName}</div>
                  <div className="text-[11px] text-[#8E8E98]">{sizeInfo}</div>
                </div>
              </div>
            )}
            {mediaType === 'image' && sizeInfo && (
              <div className="mt-2 text-[11px] text-[#34D399] font-medium px-1">{sizeInfo}</div>
            )}
          </div>
        )}

        <div className="bg-[#0B0B0D] border border-[#1F1F26] rounded-3xl p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <label className="text-xs font-medium text-[#8E8E98]">2. Type or Speak Your Answer</label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={polishing || !textAnswer.trim()}
                onClick={async () => {
                  setPolishing(true);
                  setPolishTip('');
                  try {
                    const res = await polishEnglishText(textAnswer);
                    setTextAnswer(res.improved);
                    setPolishTip(res.tip);
                    haptic(12);
                  } catch {
                    setToast('AI Polish unavailable right now.');
                  } finally {
                    setPolishing(false);
                  }
                }}
                className="tap flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-semibold border bg-[#1E142D] border-[#8B5CF6]/45 text-[#C4B5FD] disabled:opacity-40"
              >
                <Sparkles className="w-3 h-3" />
                {polishing ? 'Fixing...' : 'Polish English'}
              </button>
              <button
                type="button"
                onClick={toggleVoiceToText}
                className={`tap flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border ${
                  listening
                    ? 'bg-[#3B0D18] border-[#F43F5E] text-[#FDA4AF]'
                    : 'bg-[#15151E] border-[#2A2A38] text-[#38BDF8]'
                }`}
              >
                {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                {listening ? 'Stop Mic' : 'Speak'}
              </button>
            </div>
          </div>
          {polishTip && (
            <div className="text-[11px] text-[#6EE7B7] bg-[#081F17] border border-[#10B981]/35 rounded-xl px-3 py-1.5">
              AI Tip: {polishTip}
            </div>
          )}
          <textarea
            rows={4}
            value={textAnswer}
            onChange={(e) => setTextAnswer(e.target.value)}
            placeholder="Write your answer here, or tap Speak above and talk..."
            className="w-full p-3 rounded-2xl bg-[#121216] border border-[#1F1F26] text-sm text-[#F5F5F7] placeholder:text-[#555562] focus:outline-none focus:border-[#8B5CF6] resize-none"
          />
        </div>

        <button
          type="submit"
          disabled={busy}
          className="tap w-full h-12 rounded-2xl nls-grad-bg text-white font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <Send className="w-4 h-4" />
          {busy ? 'Compressing & Saving...' : 'Submit Work'}
        </button>
      </form>
    </div>
  );
}
