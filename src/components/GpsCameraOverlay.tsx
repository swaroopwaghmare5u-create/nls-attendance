import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  X,
  RefreshCcw,
  Zap,
  ZapOff,
  MapPin,
  Download,
  CheckCircle2,
  Paperclip,
  Upload,
  ShieldAlert,
  LogIn,
  LogOut,
} from 'lucide-react';
import { Batch, GpsMeta, User } from '../types';
import {
  checkAttendanceTiming,
  EARLY_CHECKOUT_REASONS,
  LATE_CHECKIN_REASONS,
} from '../lib/attendanceRules';
import { fetchGpsMetadata, haptic, nowISTFormatted, stampGpsWatermark } from '../lib/utils';

export type CameraMode = 'checkin' | 'checkout' | 'assignment';

export function GpsCameraOverlay({
  open,
  mode = 'checkin',
  dragOffset,
  user,
  batch,
  fallbackCentre,
  onClose,
  onMarkCheckIn,
  onMarkCheckOut,
  onAttachToAssignment,
}: {
  open: boolean;
  mode?: CameraMode;
  dragOffset?: number;
  user: User;
  batch?: Batch;
  fallbackCentre: string;
  onClose: () => void;
  onMarkCheckIn: (dataUrl: string, gps: GpsMeta, lateInfo?: { reason: string; lateMinutes: number }) => void;
  onMarkCheckOut: (
    dataUrl: string,
    gps: GpsMeta,
    earlyInfo?: { reason: string; earlyMinutes: number; parentPhone: string }
  ) => void;
  onAttachToAssignment: (dataUrl: string, gps: GpsMeta) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [facing, setFacing] = useState<'environment' | 'user'>('user');
  const [torchOn, setTorchOn] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [liveStreamReady, setLiveStreamReady] = useState(false);
  const [gps, setGps] = useState<GpsMeta | null>(null);
  const [tick, setTick] = useState(Date.now());
  const [captured, setCaptured] = useState<{ dataUrl: string; sizeKB: number; gps: GpsMeta } | null>(null);
  const [reasonInput, setReasonInput] = useState('');
  const [parentPhoneInput, setParentPhoneInput] = useState('');
  const [capturing, setCapturing] = useState(false);
  const camSwipeRef = useRef<{ startX: number; startY: number } | null>(null);

  const isAttendanceMode = mode === 'checkin' || mode === 'checkout';
  const modeLabel = mode === 'checkout' ? 'CHECK-OUT' : mode === 'checkin' ? 'CHECK-IN' : 'ASSIGNMENT';

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setTorchOn(false);
    setLiveStreamReady(false);
  }, []);

  const startCamera = useCallback(
    async (m: 'environment' | 'user') => {
      stopStream();
      setCameraError('');
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          isAttendanceMode
            ? 'Live camera is required for Check-In / Check-Out attendance. Photo upload is disabled. Open this app on your phone camera to mark live attendance.'
            : 'Live camera not available here — you may upload a photo for this assignment.'
        );
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: m, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setLiveStreamReady(true);
        const track = stream.getVideoTracks()[0];
        const caps: any = track.getCapabilities ? track.getCapabilities() : {};
        setTorchSupported(Boolean(caps.torch));
      } catch {
        setCameraError(
          isAttendanceMode
            ? 'Camera access is required for live Check-In / Check-Out. Photo upload is strictly blocked for attendance. Allow camera permission and tap Retry.'
            : 'Camera permission denied or no webcam found. Tap Upload Photo below.'
        );
      }
    },
    [stopStream, isAttendanceMode]
  );

  useEffect(() => {
    if (!open) {
      stopStream();
      setCaptured(null);
      setReasonInput('');
      setParentPhoneInput('');
      return;
    }
    const preferredFacing = mode === 'assignment' ? 'environment' : 'user';
    setFacing(preferredFacing);
    startCamera(preferredFacing);
    fetchGpsMetadata(fallbackCentre).then(setGps);
    const id = setInterval(() => setTick(Date.now()), 1000);
    return () => {
      clearInterval(id);
      stopStream();
    };
  }, [open, mode, fallbackCentre, startCamera, stopStream]);

  const flipCamera = () => {
    const next = facing === 'environment' ? 'user' : 'environment';
    setFacing(next);
    startCamera(next);
  };

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    try {
      const next = !torchOn;
      await (track as any).applyConstraints({ advanced: [{ torch: next }] });
      setTorchOn(next);
      haptic(8);
    } catch {
      // torch unavailable
    }
  };

  const handleShutter = async () => {
    if (capturing) return;
    if (isAttendanceMode && (!videoRef.current || !streamRef.current || videoRef.current.videoWidth === 0)) {
      setCameraError('Please allow live camera access first. Only live photos are accepted for Check-In / Check-Out.');
      return;
    }
    if (isAttendanceMode && !gps?.isLiveGps) {
      setCameraError('Please turn on Location / GPS access on your phone so we can stamp the exact place where this photo is taken.');
      return;
    }
    setCapturing(true);
    haptic(20);
    try {
      const activeGps = gps || (await fetchGpsMetadata(fallbackCentre));
      activeGps.capturedAt = new Date().toISOString();

      if (videoRef.current && streamRef.current && videoRef.current.videoWidth > 0) {
        const stamped = await stampGpsWatermark(
          videoRef.current,
          activeGps,
          user.name,
          batch?.name || 'NLS',
          modeLabel
        );
        setCaptured({ ...stamped, gps: activeGps });
      }
    } finally {
      setCapturing(false);
    }
  };

  const handleFileStamp = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isAttendanceMode) return; // strictly blocked
    const file = e.target.files?.[0];
    if (!file) return;
    setCapturing(true);
    try {
      const url = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = url;
      });
      const activeGps = gps || (await fetchGpsMetadata(fallbackCentre));
      activeGps.capturedAt = new Date().toISOString();
      const stamped = await stampGpsWatermark(img, activeGps, user.name, batch?.name || 'NLS', modeLabel);
      URL.revokeObjectURL(url);
      setCaptured({ ...stamped, gps: activeGps });
    } finally {
      setCapturing(false);
      e.target.value = '';
    }
  };

  const downloadPhoto = () => {
    if (!captured) return;
    const a = document.createElement('a');
    a.href = captured.dataUrl;
    a.download = `NLS_${modeLabel}_${user.rollNo}_${Date.now()}.jpg`;
    a.click();
    haptic(12);
  };

  const ist = nowISTFormatted(new Date(tick));
  const translateX = open ? '0%' : dragOffset && dragOffset > 0 ? `calc(-100% + ${dragOffset}px)` : '-100%';
  const visible = open || Boolean(dragOffset && dragOffset > 0);

  return (
    <div
      className="camera-keep-dark fixed inset-0 z-50 bg-black flex flex-col"
      style={{
        transform: `translateX(${translateX})`,
        transition: dragOffset ? 'none' : 'transform 0.24s cubic-bezier(0.22, 1, 0.36, 1)',
        pointerEvents: open ? 'auto' : 'none',
        visibility: visible ? 'visible' : 'hidden',
      }}
      aria-hidden={!open}
      onTouchStart={(e) => {
        if (!open) return;
        camSwipeRef.current = { startX: e.touches[0].clientX, startY: e.touches[0].clientY };
      }}
      onTouchEnd={(e) => {
        if (!open || !camSwipeRef.current) return;
        const dx = e.changedTouches[0].clientX - camSwipeRef.current.startX;
        const dy = Math.abs(e.changedTouches[0].clientY - camSwipeRef.current.startY);
        camSwipeRef.current = null;
        if (dx < -75 && Math.abs(dx) > dy * 1.3) {
          haptic(10);
          onClose();
        }
      }}
    >
      {/* Top Bar */}
      <div className="safe-top flex items-center justify-between px-4 py-3 bg-black/85 z-10 border-b border-[#1F1F26]">
        <div className="flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${isAttendanceMode ? 'bg-[#34D399]' : 'bg-[#38BDF8]'}`} />
          <span className="text-xs font-bold tracking-wide uppercase">
            NLS Live {modeLabel} Camera
          </span>
        </div>
        <div className="flex items-center gap-2">
          {!captured && torchSupported && (
            <button
              type="button"
              onClick={toggleTorch}
              className="tap w-9 h-9 rounded-full bg-[#16161E] flex items-center justify-center"
            >
              {torchOn ? <Zap className="w-4 h-4 text-[#FBBF24]" /> : <ZapOff className="w-4 h-4 text-[#8E8E98]" />}
            </button>
          )}
          {!captured && (
            <button
              type="button"
              onClick={flipCamera}
              className="tap w-9 h-9 rounded-full bg-[#16161E] flex items-center justify-center"
              aria-label="Flip camera"
            >
              <RefreshCcw className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              haptic(8);
              onClose();
            }}
            className="tap w-9 h-9 rounded-full bg-[#16161E] flex items-center justify-center"
            aria-label="Close camera"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Live Only Badge */}
      {isAttendanceMode && (
        <div className="bg-[#1B1206] border-b border-[#F59E0B]/35 px-4 py-1.5 flex items-center justify-center gap-1.5 text-[10.5px] font-semibold text-[#FBBF24]">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
          LIVE CAMERA ONLY — Gallery upload disabled for Check-In & Check-Out
        </div>
      )}

      {/* Viewport */}
      <div className="relative flex-1 bg-[#050507] overflow-hidden flex items-center justify-center">
        {captured ? (
          <img src={captured.dataUrl} alt="Stamped live GPS capture" className="w-full h-full object-contain" />
        ) : (
          <>
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className={`w-full h-full object-cover ${facing === 'user' ? 'scale-x-[-1]' : ''}`}
            />

            {cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center bg-[#07070B]">
                <Camera className="w-12 h-12 text-[#8B5CF6] mb-3" />
                <div className="text-sm font-bold mb-1">
                  {isAttendanceMode ? 'Live Camera Required' : 'Camera Unavailable'}
                </div>
                <p className="text-xs text-[#8E8E98] max-w-[300px] mb-4 leading-relaxed">{cameraError}</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => startCamera(facing)}
                    className="tap px-4 py-2.5 rounded-xl nls-grad-bg text-xs font-bold text-white"
                  >
                    Retry Live Camera
                  </button>
                  {!isAttendanceMode && (
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="tap px-4 py-2.5 rounded-xl bg-[#16161F] border border-[#2B2B38] text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Upload className="w-3.5 h-3.5 text-[#38BDF8]" />
                      Upload Photo
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Live GCam / GPS Map Card Overlay */}
            <div className="absolute left-3 right-3 bottom-4 rounded-2xl bg-[#07070B]/88 border border-[#8B5CF6]/55 p-2.5 flex items-center gap-2.5">
              <div className="w-14 h-14 rounded-xl bg-[#141923] border border-[#263244] shrink-0 flex items-center justify-center relative overflow-hidden">
                <div
                  className="absolute inset-0 opacity-30"
                  style={{
                    backgroundImage:
                      'linear-gradient(#38BDF8 1px, transparent 1px), linear-gradient(90deg, #38BDF8 1px, transparent 1px)',
                    backgroundSize: '12px 12px',
                  }}
                />
                <MapPin className="w-6 h-6 text-[#EC4899] relative z-10" />
              </div>
              <div className="min-w-0 flex-1 text-[10.5px] leading-tight">
                <div className="text-[#38BDF8] font-bold uppercase truncate">
                  NLS {modeLabel} • {batch?.name || 'Batch'} {gps?.isLiveGps ? '• LIVE GPS' : '• TURN ON GPS'}
                </div>
                <div className="text-white font-bold text-[11.5px] truncate mt-0.5">
                  {gps?.isLiveGps ? gps.address : 'Waiting for exact live location...'}
                </div>
                <div className="text-[#FCD34D] font-semibold truncate mt-0.5">
                  {gps?.isLiveGps ? gps.stationName : 'Enable Location Access to capture'}
                </div>
                <div className="text-[#D4D4D8] truncate mt-0.5">
                  Lat {gps?.isLiveGps ? gps.lat.toFixed(5) : '...'} • Lng {gps?.isLiveGps ? gps.lng.toFixed(5) : '...'}
                </div>
                <div className="text-[#A1A1AA] truncate mt-0.5">{ist.full}</div>
                <div className="text-[#A78BFA] font-semibold truncate mt-0.5">Student: {user.name}</div>
              </div>
            </div>
          </>
        )}
        {/* Upload input exists ONLY for non-attendance assignment mode */}
        {!isAttendanceMode && (
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleFileStamp} />
        )}
      </div>

      {/* Bottom Controls */}
      <div className="safe-bottom px-4 py-4 bg-black border-t border-[#1F1F26]">
        {captured ? (() => {
          const timing = checkAttendanceTiming(mode, batch, captured.gps.capturedAt);
          const needsReason = timing.requiresReason;
          const isEarlyLeave = timing.kind === 'early_leave';
          const cleanReason = reasonInput.trim();
          const cleanParentDigits = parentPhoneInput.replace(/\D/g, '');
          const parentPhoneValid = !isEarlyLeave || cleanParentDigits.length >= 10;
          const reasonValid = (!needsReason || cleanReason.length >= 3) && parentPhoneValid;
          const quickChips = isEarlyLeave ? EARLY_CHECKOUT_REASONS : LATE_CHECKIN_REASONS;

          return (
          <div className="space-y-2.5 max-w-[440px] mx-auto">
            <div className="text-center text-[11px] text-[#34D399] font-medium">
              Live GPS Stamp permanently burned ({captured.sizeKB} KB JPEG)
            </div>

            {needsReason && (
              <div className="p-3 rounded-2xl bg-[#26160B] border border-[#F59E0B]/55 space-y-2 text-left">
                <div className="text-[11.5px] font-bold text-[#FBBF24]">
                  {timing.kind === 'late'
                    ? `Late Check-In (${timing.actualLabel} • after ${timing.ruleLabel})`
                    : `Early Check-Out (${timing.actualLabel} • before ${timing.ruleLabel})`}
                </div>
                <p className="text-[10.5px] text-[#FDE68A]/90 leading-snug">
                  {timing.kind === 'late'
                    ? 'Please write why you are late before marking attendance. Your trainer will be notified.'
                    : 'Please write why you are leaving early before checking out. Your trainer will be notified.'}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {quickChips.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setReasonInput(chip)}
                      className={`px-2.5 py-1 rounded-full text-[10px] font-semibold border ${
                        cleanReason === chip
                          ? 'bg-[#F59E0B] border-[#F59E0B] text-black'
                          : 'bg-[#121216] border-[#F59E0B]/40 text-[#FDE68A]'
                      }`}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={reasonInput}
                  onChange={(e) => setReasonInput(e.target.value)}
                  placeholder={
                    timing.kind === 'late' ? 'Enter late reason (required)...' : 'Enter early leave reason (required)...'
                  }
                  className="w-full h-9 px-3 rounded-xl bg-[#0B0B0D] border border-[#F59E0B]/45 text-xs text-white placeholder:text-[#8E8E98] focus:outline-none focus:border-[#FBBF24]"
                />
                {isEarlyLeave && (
                  <div className="space-y-1 pt-0.5">
                    <label className="block text-[10px] font-bold text-[#FDE68A]">
                      Parent's Mobile Number * (required for early leave)
                    </label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={13}
                      value={parentPhoneInput}
                      onChange={(e) => setParentPhoneInput(e.target.value.replace(/[^\d+]/g, ''))}
                      placeholder="10-digit parent mobile number..."
                      className="w-full h-9 px-3 rounded-xl bg-[#0B0B0D] border border-[#F59E0B]/45 text-xs text-white placeholder:text-[#8E8E98] focus:outline-none focus:border-[#FBBF24]"
                    />
                  </div>
                )}
              </div>
            )}

            {mode === 'checkout' ? (
              <button
                type="button"
                disabled={!reasonValid}
                onClick={() => {
                  if (!reasonValid) return;
                  haptic(18);
                  onMarkCheckOut(
                    captured.dataUrl,
                    captured.gps,
                    needsReason
                      ? { reason: cleanReason, earlyMinutes: timing.diffMinutes, parentPhone: cleanParentDigits }
                      : undefined
                  );
                  setReasonInput('');
                  setParentPhoneInput('');
                  onClose();
                }}
                className="tap w-full h-12 rounded-2xl bg-[#EC4899] text-white font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-40"
              >
                <LogOut className="w-4 h-4" />
                {needsReason ? 'Submit Reason & Check-Out' : 'Confirm Live Check-Out Photo'}
              </button>
            ) : mode === 'checkin' ? (
              <button
                type="button"
                disabled={!reasonValid}
                onClick={() => {
                  if (!reasonValid) return;
                  haptic(18);
                  onMarkCheckIn(
                    captured.dataUrl,
                    captured.gps,
                    needsReason ? { reason: cleanReason, lateMinutes: timing.diffMinutes } : undefined
                  );
                  setReasonInput('');
                  onClose();
                }}
                className="tap w-full h-12 rounded-2xl nls-grad-bg text-white font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-40"
              >
                <LogIn className="w-4 h-4" />
                {needsReason ? 'Submit Late Reason & Mark Present' : 'Confirm Live Check-In Photo'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  haptic(18);
                  onAttachToAssignment(captured.dataUrl, captured.gps);
                  onClose();
                }}
                className="tap w-full h-12 rounded-2xl nls-grad-bg text-white font-bold text-sm flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                Attach GPS Photo to Assignment
              </button>
            )}
            <div className="grid grid-cols-2 gap-2">
              {isAttendanceMode && (
                <button
                  type="button"
                  onClick={() => {
                    haptic(12);
                    onAttachToAssignment(captured.dataUrl, captured.gps);
                    onClose();
                  }}
                  className="tap h-10 rounded-xl bg-[#121216] border border-[#242430] text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Paperclip className="w-3.5 h-3.5 text-[#38BDF8]" />
                  Attach to Work
                </button>
              )}
              <button
                type="button"
                onClick={downloadPhoto}
                className={`tap h-10 rounded-xl bg-[#121216] border border-[#242430] text-xs font-semibold flex items-center justify-center gap-1.5 ${
                  !isAttendanceMode ? 'col-span-2' : ''
                }`}
              >
                <Download className="w-3.5 h-3.5 text-[#A78BFA]" />
                Save to Phone
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setCaptured(null);
                setReasonInput('');
              }}
              className="w-full py-1.5 text-xs text-[#8E8E98]"
            >
              Retake Live Photo
            </button>
          </div>
          );
        })() : (
          <div className="flex items-center justify-around max-w-[440px] mx-auto">
            {isAttendanceMode ? (
              <div className="flex flex-col items-center gap-1 text-[#555562]" title="Gallery upload disabled for attendance">
                <span className="w-11 h-11 rounded-full bg-[#0D0D12] border border-[#1F1F26] flex items-center justify-center">
                  <ShieldAlert className="w-4 h-4 text-[#F59E0B]" />
                </span>
                <span className="text-[10px]">No Upload</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="tap flex flex-col items-center gap-1 text-[#A1A1AA]"
              >
                <span className="w-11 h-11 rounded-full bg-[#15151E] border border-[#262632] flex items-center justify-center">
                  <Upload className="w-4 h-4" />
                </span>
                <span className="text-[10px]">Gallery</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleShutter}
              disabled={capturing || (isAttendanceMode && (!liveStreamReady || !gps?.isLiveGps))}
              className="tap w-[72px] h-[72px] rounded-full p-1 nls-ring-gradient flex items-center justify-center disabled:opacity-35"
              aria-label="Capture live GPS photo"
            >
              <span className="w-full h-full rounded-full bg-white border-4 border-black flex items-center justify-center">
                <span className="w-10 h-10 rounded-full border border-black/15" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => fetchGpsMetadata(fallbackCentre).then(setGps)}
              className="tap flex flex-col items-center gap-1 text-[#A1A1AA]"
            >
              <span className="w-11 h-11 rounded-full bg-[#15151E] border border-[#262632] flex items-center justify-center">
                <MapPin className="w-4 h-4 text-[#38BDF8]" />
              </span>
              <span className="text-[10px]">GPS</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
