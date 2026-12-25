import React, { useMemo, useState } from 'react';
import { LogIn, LogOut, Clock, MapPin, AlertCircle, CheckCircle2, X } from 'lucide-react';
import { AttendanceRecord, HolidayRecord, User } from '../types';
import { getHolidayInfo } from '../lib/attendanceRules';
import { formatShortDate, haptic, todayISO, uid } from '../lib/utils';
import { MediaImg } from './MediaImg';

const REASONS = ['Local Train Delay', 'Not Feeling Well (Sick)', 'Family Emergency', 'Heavy Rain / Traffic'];

export function AttendanceView({
  user,
  attendance,
  holidays = [],
  onOpenCheckIn,
  onOpenCheckOut,
  onMarkLeave,
}: {
  user: User;
  attendance: AttendanceRecord[];
  holidays?: HolidayRecord[];
  onOpenCheckIn: () => void;
  onOpenCheckOut: () => void;
  onMarkLeave: (record: AttendanceRecord, reason: string) => void;
}) {
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [customReason, setCustomReason] = useState('');
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);

  const today = todayISO();
  const todayHoliday = getHolidayInfo(holidays, today, user.batchId);
  const myRecords = useMemo(
    () =>
      attendance
        .filter((a) => a.studentId === user.id)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [attendance, user.id]
  );

  const todayRec = myRecords.find((r) => r.date === today);
  const presentCount = myRecords.filter((r) => r.status === 'present').length;
  const lateCount = myRecords.filter((r) => r.status === 'late').length;
  const absentCount = myRecords.filter((r) => r.status === 'absent').length;
  const leaveCount = myRecords.filter((r) => r.status === 'leave').length;
  const totalTracked = myRecords.length || 1;
  const pct = Math.round(((presentCount + lateCount) / totalTracked) * 100);
  const totalHours = myRecords.reduce((sum, r) => sum + (r.hoursLogged || 0), 0);

  const [year, monthIdx] = today.split('-').map(Number);
  const monthDate = new Date(year, monthIdx - 1, 1);
  const monthLabel = monthDate.toLocaleString('en-IN', { month: 'long', year: 'numeric' });
  const daysInMonth = new Date(year, monthIdx, 0).getDate();
  const firstWeekday = monthDate.getDay();

  const recordMap = useMemo(() => {
    const m = new Map<string, AttendanceRecord>();
    for (const r of myRecords) m.set(r.date, r);
    return m;
  }, [myRecords]);

  const sendLeaveReason = (reason: string) => {
    const r = reason.trim();
    if (!r) return;
    const rec: AttendanceRecord = {
      id: recordMap.get(today)?.id || uid('att'),
      studentId: user.id,
      batchId: user.batchId,
      date: today,
      status: r.toLowerCase().includes('delay') || r.toLowerCase().includes('traffic') ? 'late' : 'leave',
      reason: r,
      hoursLogged: 0,
      source: 'leave_request',
    };
    onMarkLeave(rec, r);
    haptic(16);
    setShowLeaveModal(false);
    setCustomReason('');
  };

  return (
    <div className="px-4 pt-2 pb-28 space-y-4 nls-fade-in">
      <div>
        <h2 className="text-lg font-bold">Attendance</h2>
        <p className="text-xs text-[#8E8E98]">Live camera only — uploads blocked for Check-In & Check-Out</p>
      </div>

      {todayHoliday.isHoliday && (
        <div className="p-3 rounded-2xl bg-[#1A1228] border border-[#8B5CF6]/45 text-xs text-[#E9D5FF] flex items-center gap-2">
          <span className="text-base">🎉</span>
          <span>
            <strong>Today is a Holiday:</strong> {todayHoliday.title}. No check-in required!
          </span>
        </div>
      )}

      {/* Live Check-In / Check-Out Cards */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => {
            haptic(12);
            onOpenCheckIn();
          }}
          className={`tap p-3.5 rounded-2xl border text-left space-y-1.5 ${
            todayRec?.timeIn
              ? 'bg-[#08241A] border-[#10B981]/45'
              : 'bg-[#0B0B0D] border-[#8B5CF6]/55'
          }`}
        >
          <div className="flex items-center justify-between">
            <LogIn className={`w-5 h-5 ${todayRec?.timeIn ? 'text-[#34D399]' : 'text-[#A78BFA]'}`} />
            <span
              className={`text-[9.5px] font-bold px-2 py-0.5 rounded-full ${
                todayRec?.timeIn ? 'bg-[#10B981]/20 text-[#34D399]' : 'bg-[#8B5CF6]/20 text-[#C4B5FD]'
              }`}
            >
              {todayRec?.timeIn ? 'DONE' : 'LIVE'}
            </span>
          </div>
          <div className="text-sm font-bold">Check-In</div>
          <div className="text-[11px] text-[#A1A1AA]">
            {todayRec?.timeIn ? todayRec.timeIn : 'Tap for live photo'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            haptic(12);
            onOpenCheckOut();
          }}
          className={`tap p-3.5 rounded-2xl border text-left space-y-1.5 ${
            todayRec?.timeOut
              ? 'bg-[#08241A] border-[#10B981]/45'
              : 'bg-[#0B0B0D] border-[#EC4899]/55'
          }`}
        >
          <div className="flex items-center justify-between">
            <LogOut className={`w-5 h-5 ${todayRec?.timeOut ? 'text-[#34D399]' : 'text-[#F472B6]'}`} />
            <span
              className={`text-[9.5px] font-bold px-2 py-0.5 rounded-full ${
                todayRec?.timeOut ? 'bg-[#10B981]/20 text-[#34D399]' : 'bg-[#EC4899]/20 text-[#F9A8D4]'
              }`}
            >
              {todayRec?.timeOut ? 'DONE' : 'LIVE'}
            </span>
          </div>
          <div className="text-sm font-bold">Check-Out</div>
          <div className="text-[11px] text-[#A1A1AA]">
            {todayRec?.timeOut ? todayRec.timeOut : 'Tap when leaving'}
          </div>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="p-3 rounded-2xl bg-[#0B0B0D] border border-[#1F1F26] text-center">
          <div className="text-xl font-extrabold nls-grad-text">{pct}%</div>
          <div className="text-[10.5px] text-[#8E8E98] mt-0.5">Overall %</div>
        </div>
        <div className="p-3 rounded-2xl bg-[#0B0B0D] border border-[#1F1F26] text-center">
          <div className="text-xl font-extrabold text-[#34D399]">{presentCount + lateCount}</div>
          <div className="text-[10.5px] text-[#8E8E98] mt-0.5">Days Present</div>
        </div>
        <div className="p-3 rounded-2xl bg-[#0B0B0D] border border-[#1F1F26] text-center">
          <div className="text-xl font-extrabold text-[#38BDF8]">{totalHours.toFixed(1)}h</div>
          <div className="text-[10.5px] text-[#8E8E98] mt-0.5">Hours Logged</div>
        </div>
      </div>

      {/* Monthly Color-Coded Calendar */}
      <div className="p-4 rounded-3xl bg-[#0B0B0D] border border-[#1F1F26]">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold">{monthLabel}</h3>
          <div className="flex items-center gap-2 text-[10px] text-[#8E8E98]">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#10B981]" /> P
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#EF4444]" /> A
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#F59E0B]" /> L
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#8B5CF6]" /> H
            </span>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5 text-center text-[10px] text-[#666672] font-semibold mb-1.5">
          {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
            <div key={i}>{d}</div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: firstWeekday }).map((_, i) => (
            <div key={`e_${i}`} />
          ))}
          {Array.from({ length: daysInMonth }).map((_, idx) => {
            const day = idx + 1;
            const dateStr = `${year}-${String(monthIdx).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const rec = recordMap.get(dateStr);
            const hol = getHolidayInfo(holidays, dateStr, user.batchId);
            const isToday = dateStr === today;
            let cls = 'bg-[#121216] text-[#8E8E98] border-[#1F1F26]';
            if (rec?.status === 'present') cls = 'bg-[#082B1E] text-[#34D399] border-[#10B981]/50 font-bold';
            else if (rec?.status === 'absent') cls = 'bg-[#2C0F16] text-[#FB7185] border-[#EF4444]/50 font-bold';
            else if (rec?.status === 'late' || rec?.status === 'leave')
              cls = 'bg-[#2E2009] text-[#FBBF24] border-[#F59E0B]/50 font-bold';
            else if (hol.isHoliday)
              cls = 'bg-[#1C1230] text-[#C4B5FD] border-[#8B5CF6]/45 font-bold';

            return (
              <div
                key={dateStr}
                title={hol.isHoliday ? hol.title : undefined}
                className={`h-9 rounded-xl border flex flex-col items-center justify-center text-xs ${cls} ${
                  isToday ? 'ring-2 ring-[#8B5CF6]' : ''
                }`}
              >
                <span className="leading-none">{day}</span>
                {!rec && hol.isHoliday && <span className="text-[7px] uppercase leading-none mt-0.5">HOL</span>}
              </div>
            );
          })}
        </div>

        <div className="flex justify-between text-[11px] text-[#8E8E98] mt-3 pt-3 border-t border-[#18181F]">
          <span>Present: {presentCount}</span>
          <span>Late/Leave: {lateCount + leaveCount}</span>
          <span>Absent: {absentCount}</span>
        </div>
      </div>

      {/* Inform Late / Leave */}
      <button
        type="button"
        onClick={() => {
          haptic(12);
          setShowLeaveModal(true);
        }}
        className="tap w-full py-3.5 px-4 rounded-2xl bg-[#1A1508] border border-[#F59E0B]/40 text-[#FBBF24] font-semibold text-sm flex items-center justify-center gap-2"
      >
        <AlertCircle className="w-4 h-4" />
        Inform Late / Leave to Trainer
      </button>

      {/* GPS History */}
      <div className="space-y-2.5">
        <h3 className="text-sm font-bold">Check-In & Check-Out History</h3>
        {myRecords.slice(0, 10).map((r) => (
          <div key={r.id} className="flex items-center gap-3 p-3 rounded-2xl bg-[#0B0B0D] border border-[#1F1F26]">
            {r.photoUrl ? (
              <MediaImg
                src={r.photoUrl}
                alt="Check-in"
                className="w-12 h-12 rounded-xl object-cover border border-[#1F1F26] shrink-0"
                onClick={() => setSelectedPhoto(r.photoUrl!)}
              />
            ) : (
              <div
                className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
                  r.status === 'present'
                    ? 'bg-[#082B1E] text-[#34D399]'
                    : r.status === 'absent'
                    ? 'bg-[#2C0F16] text-[#FB7185]'
                    : 'bg-[#2E2009] text-[#FBBF24]'
                }`}
              >
                {r.status === 'present' ? <CheckCircle2 className="w-5 h-5" /> : <Clock className="w-5 h-5" />}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#F5F5F7] capitalize">
                  {formatShortDate(r.date)} • {r.status}
                </span>
                <span className="text-[10px] text-[#38BDF8] font-medium">
                  {r.timeIn || '—'} {r.timeOut ? `→ ${r.timeOut}` : ''}
                </span>
              </div>
              {r.stationName && (
                <div className="text-[11px] text-[#8E8E98] flex items-center gap-1 mt-0.5 truncate">
                  <MapPin className="w-3 h-3 shrink-0" />
                  <span className="truncate">{r.stationName}</span>
                </div>
              )}
              {r.reason && <div className="text-[11px] text-[#FBBF24] mt-0.5">Note: {r.reason}</div>}
              {r.earlyLeave && r.earlyLeaveReason && (
                <div className="text-[11px] text-[#FB7185] mt-0.5">
                  Early Leave: {r.earlyLeaveReason}
                  {r.earlyLeaveParentPhone ? ` • Parent: ${r.earlyLeaveParentPhone}` : ''}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Quick Late/Leave Sheet */}
      {showLeaveModal && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-end sm:items-center justify-center p-3 nls-fade-in">
          <div className="w-full max-w-[440px] bg-[#0B0B0D] border border-[#1F1F26] rounded-3xl p-4 space-y-3 nls-slide-up">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Inform Late / Leave</h3>
              <button
                type="button"
                onClick={() => setShowLeaveModal(false)}
                className="tap w-9 h-9 rounded-full bg-[#15151C] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#8E8E98]">Tap a quick reason — sends straight to your Trainer chat:</p>
            <div className="grid grid-cols-1 gap-2">
              {REASONS.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  onClick={() => sendLeaveReason(reason)}
                  className="tap w-full text-left px-4 py-3 rounded-2xl bg-[#121216] border border-[#1F1F26] text-sm font-medium hover:border-[#F59E0B]"
                >
                  {reason}
                </button>
              ))}
            </div>
            <div className="flex gap-2 pt-1">
              <input
                type="text"
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
                placeholder="Or type another reason..."
                className="flex-1 h-11 px-3 rounded-xl bg-[#121216] border border-[#1F1F26] text-sm text-[#F5F5F7] focus:outline-none focus:border-[#F59E0B]"
              />
              <button
                type="button"
                onClick={() => sendLeaveReason(customReason)}
                className="tap px-4 h-11 rounded-xl bg-[#F59E0B] text-black font-bold text-xs"
              >
                Send
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedPhoto && (
        <div className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-4" onClick={() => setSelectedPhoto(null)}>
          <MediaImg src={selectedPhoto} alt="Live GPS Photo" className="max-w-full max-h-[85vh] rounded-2xl" />
        </div>
      )}
    </div>
  );
}
