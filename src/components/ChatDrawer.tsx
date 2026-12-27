import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Send,
  Mic,
  MicOff,
  Image as ImageIcon,
  FileText,
  Link2,
  Megaphone,
  ArrowLeft,
  Volume2,
  Check,
  CheckCheck,
  Clock,
  Reply,
  Trash2,
  ExternalLink,
  Search,
  Download,
} from 'lucide-react';
import { Batch, Message, User } from '../types';
import {
  compressImage,
  formatChatDateDivider,
  formatChatInboxStamp,
  formatShortTime,
  haptic,
  isoDateKeyIST,
  uid,
} from '../lib/utils';
import { getMediaBlob } from '../lib/db';
import { extractFirstUrl, formatBytes, uploadFileToGoogleDrive } from '../lib/gdriveSync';
import { dmThreadId, matchesThreadId } from '../lib/notifications';
import { safeUrl, sanitizeText } from '../lib/security';
import { MediaImg } from './MediaImg';

const QUICK_REACTIONS = ['❤️', '👍', '✅', '🔥'];
const MSG_PAGE_SIZE = 50;

function useDebouncedValue<T>(value: T, delayMs = 180): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(t);
  }, [value, delayMs]);
  return debounced;
}

export function ChatDrawer({
  open,
  currentUser,
  users,
  batches,
  messages,
  driveUrl,
  initialThreadId,
  backSignal,
  onClose,
  onSendMessage,
  onUpdateMessage,
  onDeleteMessage,
  onMarkThreadRead,
}: {
  open: boolean;
  currentUser: User;
  users: User[];
  batches: Batch[];
  messages: Message[];
  driveUrl: string;
  initialThreadId?: string;
  backSignal?: { count: number; handledRef: React.MutableRefObject<boolean> };
  onClose: () => void;
  onSendMessage: (msg: Message) => void;
  onUpdateMessage: (id: string, patch: Partial<Message>) => void;
  onDeleteMessage: (id: string) => void;
  onMarkThreadRead: (threadId: string) => void;
}) {
  const [activeThreadId, setActiveThreadId] = useState<string | null>(initialThreadId || null);
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 180);
  const [visibleLimit, setVisibleLimit] = useState(MSG_PAGE_SIZE);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [showLinkBox, setShowLinkBox] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkTitle, setLinkTitle] = useState('');
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [lightboxImg, setLightboxImg] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [reactTargetId, setReactTargetId] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const imgRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const swipeCloseRef = useRef<{ startX: number; startY: number } | null>(null);

  useEffect(() => {
    if (!open) {
      setActiveThreadId(null);
      setQuery('');
      setReplyTo(null);
      setReactTargetId(null);
      return;
    }
    if (initialThreadId) {
      setActiveThreadId(initialThreadId);
    } else {
      setActiveThreadId(null);
    }
  }, [open, initialThreadId]);

  // Allow hardware Back button / parent popstate to navigate thread -> inbox -> close
  useEffect(() => {
    if (!open || !backSignal || backSignal.count === 0) return;
    if (lightboxImg) {
      backSignal.handledRef.current = true;
      setLightboxImg(null);
    } else if (activeThreadId) {
      backSignal.handledRef.current = true;
      setActiveThreadId(null);
      setQuery('');
      setReplyTo(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backSignal?.count]);

  useEffect(() => {
    setVisibleLimit(MSG_PAGE_SIZE);
  }, [activeThreadId]);

  useEffect(() => {
    if (open && activeThreadId) {
      onMarkThreadRead(activeThreadId);
      requestAnimationFrame(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activeThreadId, messages.length]);

  const threads = useMemo(() => {
    const items: {
      id: string;
      title: string;
      subtitle: string;
      isBatch: boolean;
      receiverId: string;
      batchId?: string;
      unread: number;
      last?: Message;
    }[] = [];

    if (currentUser.role === 'student') {
      const b = batches.find((x) => x.id === currentUser.batchId);
      const batchTid = `batch:${currentUser.batchId}`;
      const batchMsgs = messages.filter((m) => m.threadId === batchTid);
      items.push({
        id: batchTid,
        title: `${b?.name || 'My Batch'} Broadcasts`,
        subtitle: 'Announcements, PDFs & links from Trainer',
        isBatch: true,
        receiverId: 'batch',
        batchId: currentUser.batchId,
        unread: batchMsgs.filter((m) => !m.read && m.senderId !== currentUser.id).length,
        last: batchMsgs[batchMsgs.length - 1],
      });

      const allTid = 'batch:all';
      const allMsgs = messages.filter((m) => m.threadId === allTid);
      items.push({
        id: allTid,
        title: 'All Batches Notice Channel',
        subtitle: 'Institute-wide files & updates',
        isBatch: true,
        receiverId: 'all',
        batchId: 'all',
        unread: allMsgs.filter((m) => !m.read && m.senderId !== currentUser.id).length,
        last: allMsgs[allMsgs.length - 1],
      });

      for (const t of users.filter((u) => u.role === 'admin')) {
        const tid = dmThreadId(currentUser.id, t.id);
        const dmMsgs = messages.filter((m) => matchesThreadId(m.threadId, tid));
        items.push({
          id: tid,
          title: t.name,
          subtitle: 'Direct chat with Trainer',
          isBatch: false,
          receiverId: t.id,
          batchId: currentUser.batchId,
          unread: dmMsgs.filter((m) => !m.read && m.senderId !== currentUser.id).length,
          last: dmMsgs[dmMsgs.length - 1],
        });
      }
    } else {
      const allTid = 'batch:all';
      const allMsgs = messages.filter((m) => m.threadId === allTid);
      items.push({
        id: allTid,
        title: 'All Students Broadcast',
        subtitle: 'Send text, PDF, photo or link to everyone',
        isBatch: true,
        receiverId: 'all',
        batchId: 'all',
        unread: 0,
        last: allMsgs[allMsgs.length - 1],
      });

      for (const b of batches) {
        const tid = `batch:${b.id}`;
        const batchMsgs = messages.filter((m) => m.threadId === tid);
        const count = users.filter((u) => u.role === 'student' && u.batchId === b.id).length;
        items.push({
          id: tid,
          title: `${b.name} Channel`,
          subtitle: `${count} student(s) • ${b.stream}`,
          isBatch: true,
          receiverId: 'batch',
          batchId: b.id,
          unread: 0,
          last: batchMsgs[batchMsgs.length - 1],
        });
      }
      for (const s of users.filter((u) => u.role === 'student')) {
        const tid = dmThreadId(currentUser.id, s.id);
        const dmMsgs = messages.filter((m) => matchesThreadId(m.threadId, tid));
        const b = batches.find((x) => x.id === s.batchId);
        items.push({
          id: tid,
          title: s.name,
          subtitle: `${b?.name || ''} • ${s.rollNo}`,
          isBatch: false,
          receiverId: s.id,
          batchId: s.batchId,
          unread: dmMsgs.filter((m) => !m.read && m.senderId !== currentUser.id).length,
          last: dmMsgs[dmMsgs.length - 1],
        });
      }
    }

    const q = debouncedQuery.trim().toLowerCase();
    return q ? items.filter((t) => t.title.toLowerCase().includes(q) || t.subtitle.toLowerCase().includes(q)) : items;
  }, [currentUser, users, batches, messages, debouncedQuery]);

  const activeThread = threads.find((t) => matchesThreadId(t.id, activeThreadId || ''));
  const threadMsgs = useMemo(() => {
    if (!activeThread) return [];
    const list = messages
      .filter((m) => matchesThreadId(m.threadId, activeThread.id))
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    const q = debouncedQuery.trim().toLowerCase();
    return q ? list.filter((m) => m.text?.toLowerCase().includes(q) || m.fileName?.toLowerCase().includes(q)) : list;
  }, [activeThread, messages, debouncedQuery]);

  const displayedMsgs = useMemo(() => {
    if (debouncedQuery.trim()) return threadMsgs;
    if (threadMsgs.length <= visibleLimit) return threadMsgs;
    return threadMsgs.slice(threadMsgs.length - visibleLimit);
  }, [threadMsgs, visibleLimit, debouncedQuery]);
  const hiddenMsgCount = threadMsgs.length - displayedMsgs.length;

  if (!open) return null;

  const sendText = () => {
    if (!activeThread || !text.trim()) return;
    const raw = sanitizeText(text, 2000);
    if (!raw) return;
    const detectedUrl = safeUrl(extractFirstUrl(raw));
    onSendMessage({
      id: uid('m'),
      threadId: activeThread.id,
      senderId: currentUser.id,
      receiverId: activeThread.receiverId,
      batchId: activeThread.batchId,
      text: raw,
      linkUrl: detectedUrl || undefined,
      replyToId: replyTo?.id,
      replyText: replyTo?.text?.slice(0, 80) || replyTo?.fileName,
      deliveryStatus: driveUrl ? 'sending' : 'sent',
      read: false,
      timestamp: new Date().toISOString(),
    });
    setText('');
    setReplyTo(null);
    haptic(8);
  };

  const sendLinkCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !linkUrl.trim()) return;
    let url = linkUrl.trim();
    if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
    const cleanUrl = safeUrl(url);
    if (!cleanUrl) {
      setError('Please enter a valid http/https link.');
      return;
    }
    onSendMessage({
      id: uid('m'),
      threadId: activeThread.id,
      senderId: currentUser.id,
      receiverId: activeThread.receiverId,
      batchId: activeThread.batchId,
      text: sanitizeText(linkTitle, 160) || cleanUrl,
      linkUrl: cleanUrl,
      replyToId: replyTo?.id,
      replyText: replyTo?.text?.slice(0, 80),
      deliveryStatus: driveUrl ? 'sending' : 'sent',
      read: false,
      timestamp: new Date().toISOString(),
    });
    setLinkUrl('');
    setLinkTitle('');
    setShowLinkBox(false);
    setReplyTo(null);
    haptic(10);
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeThread) return;
    setError('');
    const msgId = uid('m');
    try {
      const comp = await compressImage(file, 1080, 180);
      // 1. Optimistic instant render (0 ms Instagram feel!)
      onSendMessage({
        id: msgId,
        threadId: activeThread.id,
        senderId: currentUser.id,
        receiverId: activeThread.receiverId,
        batchId: activeThread.batchId,
        text: text.trim() || 'Photo',
        imageUrl: comp.dataUrl,
        fileName: file.name,
        fileType: 'image',
        deliveryStatus: 'sending',
        uploadPct: 10,
        read: false,
        timestamp: new Date().toISOString(),
      });
      setText('');
      haptic(12);

      // 2. Async upload straight to YOUR 5 TB Google Drive (or IndexedDB offline fallback)
      const uploaded = await uploadFileToGoogleDrive(
        driveUrl,
        comp.dataUrl,
        'chat_photos',
        `${msgId}.jpg`,
        (pct) => onUpdateMessage(msgId, { uploadPct: pct })
      );
      onUpdateMessage(msgId, { imageUrl: uploaded.url, uploadPct: 100, deliveryStatus: 'sent' });
    } catch {
      setError('Could not share photo. Try again.');
      onUpdateMessage(msgId, { deliveryStatus: 'failed' });
    } finally {
      e.target.value = '';
    }
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeThread) return;
    setError('');
    if (file.size > 10 * 1024 * 1024) {
      setError('Please choose a PDF/document smaller than 10 MB.');
      e.target.value = '';
      return;
    }
    const msgId = uid('m');
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    try {
      onSendMessage({
        id: msgId,
        threadId: activeThread.id,
        senderId: currentUser.id,
        receiverId: activeThread.receiverId,
        batchId: activeThread.batchId,
        text: text.trim() || file.name,
        fileName: file.name,
        fileSize: file.size,
        fileType: isPdf ? 'pdf' : 'doc',
        deliveryStatus: 'sending',
        uploadPct: 8,
        read: false,
        timestamp: new Date().toISOString(),
      });
      setText('');
      haptic(12);

      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const uploaded = await uploadFileToGoogleDrive(
        driveUrl,
        file,
        'chat_pdfs',
        `${msgId}_${safeName}`,
        (pct) => onUpdateMessage(msgId, { uploadPct: pct })
      );
      onUpdateMessage(msgId, { fileUrl: uploaded.url, uploadPct: 100, deliveryStatus: 'sent' });
    } catch {
      setError('Could not upload document.');
      onUpdateMessage(msgId, { deliveryStatus: 'failed' });
    } finally {
      e.target.value = '';
    }
  };

  const toggleVoiceNote = async () => {
    setError('');
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      if (timerRef.current) clearInterval(timerRef.current);
      setRecSeconds(0);
      return;
    }
    if (!activeThread) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Voice recording not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        const msgId = uid('m');
        onSendMessage({
          id: msgId,
          threadId: activeThread.id,
          senderId: currentUser.id,
          receiverId: activeThread.receiverId,
          batchId: activeThread.batchId,
          text: 'Voice Note',
          deliveryStatus: 'sending',
          uploadPct: 20,
          read: false,
          timestamp: new Date().toISOString(),
        });
        const uploaded = await uploadFileToGoogleDrive(
          driveUrl,
          blob,
          'chat_voice',
          `${msgId}.webm`,
          (pct) => onUpdateMessage(msgId, { uploadPct: pct })
        );
        onUpdateMessage(msgId, { voiceUrl: uploaded.url, uploadPct: 100, deliveryStatus: 'sent' });
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
      setRecSeconds(0);
      timerRef.current = window.setInterval(() => setRecSeconds((s) => s + 1), 1000);
      haptic(14);
    } catch {
      setError('Microphone permission denied.');
    }
  };

  const toggleReaction = (msg: Message, emoji: string) => {
    const reactions = { ...(msg.reactions || {}) };
    const list = reactions[emoji] ? [...reactions[emoji]] : [];
    const idx = list.indexOf(currentUser.id);
    if (idx >= 0) list.splice(idx, 1);
    else list.push(currentUser.id);
    if (list.length > 0) reactions[emoji] = list;
    else delete reactions[emoji];
    onUpdateMessage(msg.id, { reactions });
    setReactTargetId(null);
    haptic(6);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black flex flex-col max-w-[480px] mx-auto nls-fade-in"
      onTouchStart={(e) => {
        swipeCloseRef.current = { startX: e.touches[0].clientX, startY: e.touches[0].clientY };
      }}
      onTouchEnd={(e) => {
        if (!swipeCloseRef.current) return;
        const dx = e.changedTouches[0].clientX - swipeCloseRef.current.startX;
        const dy = Math.abs(e.changedTouches[0].clientY - swipeCloseRef.current.startY);
        swipeCloseRef.current = null;
        // Swipe right in Chat: Thread -> Inbox -> Close (exact Instagram DM feel!)
        if (dx > 85 && dx > dy * 1.4) {
          haptic(8);
          if (activeThreadId) {
            setActiveThreadId(null);
            setQuery('');
            setReplyTo(null);
          } else {
            onClose();
          }
        }
      }}
    >
      {/* Header */}
      <div className="safe-top flex items-center justify-between px-4 py-3 border-b border-[#1F1F26] bg-[#07070A]">
        <div className="flex items-center gap-2.5 min-w-0">
          {activeThread && (
            <button
              type="button"
              onClick={() => {
                setActiveThreadId(null);
                setQuery('');
                setReplyTo(null);
              }}
              className="tap w-9 h-9 rounded-full bg-[#14141C] flex items-center justify-center shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="min-w-0">
            <h2 className="text-sm font-bold truncate flex items-center gap-1.5">
              {activeThread ? activeThread.title : 'NLS Messages'}
              <span
                className={`w-2 h-2 rounded-full ${driveUrl ? 'bg-[#34D399]' : 'bg-[#FBBF24]'}`}
                title={driveUrl ? 'Live Sync Active' : 'Offline Mode'}
              />
            </h2>
            <p className="text-[10.5px] text-[#8E8E98] truncate">
              {activeThread
                ? activeThread.subtitle
                : driveUrl
                ? 'Photos, PDFs, Links & Voice Notes'
                : 'Offline Mode • Local messages'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="tap w-9 h-9 rounded-full bg-[#14141C] flex items-center justify-center shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Search Bar */}
      <div className="px-3 py-2 border-b border-[#14141A] bg-[#050507]">
        <div className="flex items-center gap-2 h-9 px-3 rounded-xl bg-[#121216] border border-[#1F1F26]">
          <Search className="w-3.5 h-3.5 text-[#8E8E98] shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={activeThread ? 'Search messages or PDFs...' : 'Search batches or students...'}
            className="flex-1 bg-transparent text-xs text-[#F5F5F7] placeholder:text-[#666672] focus:outline-none"
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} className="text-[#8E8E98]">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Thread List */}
      {!activeThread ? (
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {threads.length === 0 ? (
            <div className="text-center text-xs text-[#8E8E98] py-12">
              No chats found yet. Add students in Trainer Dashboard to start messaging.
            </div>
          ) : (
            threads.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  haptic(8);
                  setQuery('');
                  setActiveThreadId(t.id);
                }}
                className="tap w-full flex items-center gap-3 p-3 rounded-2xl bg-[#0B0B0D] border border-[#1F1F26] text-left"
              >
                <div
                  className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 font-bold text-xs ${
                    t.isBatch ? 'nls-grad-bg text-white' : 'bg-[#171722] border border-[#2B2B3A] text-[#F5F5F7]'
                  }`}
                >
                  {t.isBatch ? <Megaphone className="w-5 h-5" /> : t.title.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#F5F5F7] truncate">{t.title}</span>
                    {t.last && (
                      <span className="text-[10px] text-[#8E8E98] shrink-0">
                        {formatChatInboxStamp(t.last.timestamp)}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[#8E8E98] truncate mt-0.5">
                    {t.last ? (t.last.fileName ? `📄 ${t.last.fileName}` : t.last.text) : t.subtitle}
                  </div>
                </div>
                {t.unread > 0 && (
                  <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#EF4444] text-[10px] font-bold text-white flex items-center justify-center shrink-0">
                    {t.unread}
                  </span>
                )}
              </button>
            ))
          )}
        </div>
      ) : (
        <>
          {/* Messages List */}
          <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2.5">
            {displayedMsgs.length === 0 ? (
              <div className="text-center text-xs text-[#8E8E98] py-12 space-y-1">
                <div className="font-semibold text-[#F5F5F7]">No messages yet</div>
                <p>Share text, compressed photos, PDFs, links, or voice notes instantaneously.</p>
              </div>
            ) : (
              <>
                {hiddenMsgCount > 0 && (
                  <div className="flex justify-center pb-1">
                    <button
                      type="button"
                      onClick={() => setVisibleLimit((n) => n + MSG_PAGE_SIZE)}
                      className="tap px-3 py-1 rounded-full bg-[#121216] border border-[#242430] text-[10.5px] font-semibold text-[#38BDF8]"
                    >
                      Load earlier messages ({hiddenMsgCount})
                    </button>
                  </div>
                )}
                {displayedMsgs.map((m, idx) => {
                  const curDateKey = isoDateKeyIST(m.timestamp);
                  const prevDateKey = idx > 0 ? isoDateKeyIST(displayedMsgs[idx - 1].timestamp) : null;
                  const showDateDivider = idx === 0 || curDateKey !== prevDateKey;
                  return (
                    <React.Fragment key={m.id}>
                      {showDateDivider && (
                        <div className="flex justify-center py-1.5">
                          <span className="px-3 py-1 rounded-full bg-[#121216] border border-[#1F1F26] text-[10.5px] font-semibold text-[#A1A1AA] shadow-sm">
                            {formatChatDateDivider(m.timestamp)}
                          </span>
                        </div>
                      )}
                      <MessageBubble
                        msg={m}
                        mine={m.senderId === currentUser.id}
                        senderName={users.find((u) => u.id === m.senderId)?.name || 'NLS'}
                        showSender={activeThread.isBatch}
                        showReactBar={reactTargetId === m.id}
                        onToggleReactBar={() => setReactTargetId(reactTargetId === m.id ? null : m.id)}
                        onReact={(e) => toggleReaction(m, e)}
                        onReply={() => setReplyTo(m)}
                        onDelete={() => onDeleteMessage(m.id)}
                        onOpenImage={(url) => setLightboxImg(url)}
                      />
                    </React.Fragment>
                  );
                })}
              </>
            )}
            <div ref={endRef} />
          </div>

          {error && (
            <div className="mx-3 mb-2 text-[11px] text-[#FDA4AF] bg-[#260D14] border border-[#5B1D2C] rounded-xl px-3 py-1.5">
              {error}
            </div>
          )}

          {/* Share Link Popover */}
          {showLinkBox && (
            <form onSubmit={sendLinkCard} className="mx-3 mb-2 p-3 rounded-2xl bg-[#121216] border border-[#2B2B3B] space-y-2">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="flex items-center gap-1.5 text-[#38BDF8]">
                  <Link2 className="w-3.5 h-3.5" /> Share Link Card
                </span>
                <button type="button" onClick={() => setShowLinkBox(false)} className="text-[#8E8E98]">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <input
                required
                type="text"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="Paste URL (e.g. youtube.com/... or docs.google.com/...)"
                className="w-full h-9 px-3 rounded-xl bg-[#0B0B0D] border border-[#1F1F26] text-xs"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={linkTitle}
                  onChange={(e) => setLinkTitle(e.target.value)}
                  placeholder="Optional title / note..."
                  className="flex-1 h-9 px-3 rounded-xl bg-[#0B0B0D] border border-[#1F1F26] text-xs"
                />
                <button type="submit" className="tap px-4 h-9 rounded-xl nls-grad-bg text-xs font-bold text-white">
                  Send
                </button>
              </div>
            </form>
          )}

          {/* Reply Preview Strip */}
          {replyTo && (
            <div className="mx-3 mb-1.5 px-3 py-2 rounded-xl bg-[#14141F] border-l-2 border-[#8B5CF6] flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="text-[10px] font-bold text-[#A78BFA]">Replying to</div>
                <div className="truncate text-[#C4C4CE]">{replyTo.fileName || replyTo.text}</div>
              </div>
              <button type="button" onClick={() => setReplyTo(null)} className="text-[#8E8E98]">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Composer */}
          {activeThread.isBatch && currentUser.role === 'student' ? (
            <div className="safe-bottom px-4 py-3 border-t border-[#1F1F26] text-center text-xs text-[#8E8E98]">
              Broadcast channel (read-only). Open your Trainer's direct chat to reply.
            </div>
          ) : (
            <div className="safe-bottom px-2.5 py-2.5 border-t border-[#1F1F26] bg-[#07070A] space-y-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => imgRef.current?.click()}
                  className="tap w-9 h-9 rounded-full bg-[#14141C] border border-[#242430] flex items-center justify-center shrink-0"
                  title="Send Photo"
                >
                  <ImageIcon className="w-4 h-4 text-[#38BDF8]" />
                </button>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="tap w-9 h-9 rounded-full bg-[#14141C] border border-[#242430] flex items-center justify-center shrink-0"
                  title="Send PDF or Document"
                >
                  <FileText className="w-4 h-4 text-[#F472B6]" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowLinkBox((s) => !s)}
                  className="tap w-9 h-9 rounded-full bg-[#14141C] border border-[#242430] flex items-center justify-center shrink-0"
                  title="Share Link"
                >
                  <Link2 className="w-4 h-4 text-[#A78BFA]" />
                </button>
                <button
                  type="button"
                  onClick={toggleVoiceNote}
                  className={`tap w-9 h-9 rounded-full flex items-center justify-center shrink-0 border ${
                    recording
                      ? 'bg-[#3B0D18] border-[#F43F5E] text-[#FDA4AF]'
                      : 'bg-[#14141C] border-[#242430] text-[#34D399]'
                  }`}
                  title="Record Voice Note"
                >
                  {recording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>

                <input
                  type="text"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && sendText()}
                  placeholder={recording ? `Recording ${recSeconds}s... tap mic to send` : 'Message or paste link...'}
                  className="flex-1 min-w-0 h-10 px-3.5 rounded-full bg-[#121216] border border-[#1F1F26] text-sm text-[#F5F5F7] placeholder:text-[#666672] focus:outline-none focus:border-[#8B5CF6]"
                />

                <button
                  type="button"
                  onClick={sendText}
                  className="tap w-10 h-10 rounded-full nls-grad-bg flex items-center justify-center shrink-0"
                  aria-label="Send"
                >
                  <Send className="w-4 h-4 text-white" />
                </button>
              </div>
              <input ref={imgRef} type="file" accept="image/*" className="hidden" onChange={handleImagePick} />
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt"
                className="hidden"
                onChange={handleFilePick}
              />
            </div>
          )}
        </>
      )}

      {/* Fullscreen Image Lightbox */}
      {lightboxImg && (
        <div
          className="fixed inset-0 z-[80] bg-black/95 flex items-center justify-center p-3"
          onClick={() => setLightboxImg(null)}
        >
          <button
            type="button"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-[#1B1B24] flex items-center justify-center"
            onClick={() => setLightboxImg(null)}
          >
            <X className="w-5 h-5" />
          </button>
          <MediaImg src={lightboxImg} alt="Preview" className="max-w-full max-h-[88vh] rounded-2xl object-contain" />
        </div>
      )}
    </div>
  );
}

const MessageBubble = memo(function MessageBubble({
  msg,
  mine,
  senderName,
  showSender,
  showReactBar,
  onToggleReactBar,
  onReact,
  onReply,
  onDelete,
  onOpenImage,
}: {
  msg: Message;
  mine: boolean;
  senderName: string;
  showSender: boolean;
  showReactBar: boolean;
  onToggleReactBar: () => void;
  onReact: (emoji: string) => void;
  onReply: () => void;
  onDelete: () => void;
  onOpenImage: (url: string) => void;
}) {
  const [resolvedFileUrl, setResolvedFileUrl] = useState<string | undefined>(
    msg.fileUrl && !msg.fileUrl.startsWith('idb:') ? msg.fileUrl : undefined
  );

  useEffect(() => {
    if (!msg.fileUrl || !msg.fileUrl.startsWith('idb:')) {
      setResolvedFileUrl(msg.fileUrl);
      return;
    }
    getMediaBlob(msg.fileUrl).then(setResolvedFileUrl);
  }, [msg.fileUrl]);

  const reactions = Object.entries(msg.reactions || {}).filter(([, ids]) => ids.length > 0);
  const uploading = msg.deliveryStatus === 'sending' && typeof msg.uploadPct === 'number' && msg.uploadPct < 100;

  let domain = '';
  if (msg.linkUrl) {
    try {
      domain = new URL(msg.linkUrl).hostname.replace(/^www\./, '');
    } catch {
      domain = 'Link';
    }
  }

  return (
    <div className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
      {showReactBar && (
        <div className="mb-1 flex items-center gap-1 px-2 py-1 rounded-full bg-[#191924] border border-[#2C2C3C]">
          {QUICK_REACTIONS.map((e) => (
            <button key={e} type="button" onClick={() => onReact(e)} className="tap text-sm px-1">
              {e}
            </button>
          ))}
          <button type="button" onClick={onReply} className="tap p-1 text-[#38BDF8]" title="Reply">
            <Reply className="w-3.5 h-3.5" />
          </button>
          {mine && (
            <button type="button" onClick={onDelete} className="tap p-1 text-[#FB7185]" title="Delete">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      <div
        onClick={onToggleReactBar}
        className={`max-w-[84%] rounded-2xl px-3.5 py-2.5 text-[13px] cursor-pointer ${
          mine
            ? 'bg-[#2B1F4A] border border-[#8B5CF6]/45 text-white rounded-br-sm'
            : 'bg-[#121216] border border-[#1F1F26] text-[#F5F5F7] rounded-bl-sm'
        }`}
      >
        {!mine && showSender && (
          <div className="text-[10px] font-bold text-[#38BDF8] mb-0.5">{senderName}</div>
        )}

        {msg.replyText && (
          <div className="mb-1.5 px-2 py-1 rounded-lg bg-black/30 border-l-2 border-[#38BDF8] text-[10.5px] text-[#C4C4CE] truncate">
            {msg.replyText}
          </div>
        )}

        {msg.imageUrl && (
          <div className="mb-1.5 relative">
            <MediaImg
              src={msg.imageUrl}
              alt="Shared photo"
              className="rounded-xl max-h-60 w-full object-cover"
              onClick={() => onOpenImage(msg.imageUrl!)}
            />
          </div>
        )}

        {(msg.fileType === 'pdf' || msg.fileType === 'doc') && (
          <div className="mb-1.5 p-2.5 rounded-xl bg-black/35 border border-white/10 flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-[#2A1322] flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5 text-[#F472B6]" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold truncate">{msg.fileName || 'Document'}</div>
              <div className="text-[10px] text-[#A1A1AA]">
                {msg.fileType.toUpperCase()} {msg.fileSize ? `• ${formatBytes(msg.fileSize)}` : ''}
              </div>
            </div>
            {resolvedFileUrl && (
              <a
                href={resolvedFileUrl}
                target="_blank"
                rel="noreferrer"
                download={msg.fileName}
                onClick={(e) => e.stopPropagation()}
                className="tap w-8 h-8 rounded-full bg-[#1C2838] flex items-center justify-center shrink-0"
              >
                <Download className="w-3.5 h-3.5 text-[#38BDF8]" />
              </a>
            )}
          </div>
        )}

        {msg.linkUrl && (
          <a
            href={msg.linkUrl}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="mb-1.5 p-2.5 rounded-xl bg-black/35 border border-[#38BDF8]/30 flex items-center justify-between gap-2"
          >
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase text-[#38BDF8]">{domain}</div>
              <div className="text-xs font-medium text-white truncate">{msg.text}</div>
            </div>
            <ExternalLink className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
          </a>
        )}

        {msg.voiceUrl ? (
          <VoiceBubble voiceRef={msg.voiceUrl} />
        ) : (
          !msg.linkUrl &&
          !(msg.fileType === 'pdf' && msg.text === msg.fileName) && (
            <div className="whitespace-pre-wrap leading-relaxed">{msg.text}</div>
          )
        )}

        {uploading && (
          <div className="mt-1.5 h-1 rounded-full bg-white/15 overflow-hidden">
            <div className="h-full bg-[#38BDF8] transition-all" style={{ width: `${msg.uploadPct}%` }} />
          </div>
        )}

        <div className={`text-[9.5px] mt-1 flex items-center justify-end gap-1 ${mine ? 'text-[#C4B5FD]' : 'text-[#8E8E98]'}`}>
          <span>{formatShortTime(msg.timestamp)}</span>
          {mine &&
            (msg.deliveryStatus === 'sending' ? (
              <Clock className="w-3 h-3" />
            ) : msg.read ? (
              <CheckCheck className="w-3.5 h-3.5 text-[#38BDF8]" />
            ) : (
              <Check className="w-3 h-3" />
            ))}
        </div>
      </div>

      {reactions.length > 0 && (
        <div className="flex gap-1 -mt-1.5 px-1">
          {reactions.map(([emoji, ids]) => (
            <span
              key={emoji}
              className="px-1.5 py-0.5 rounded-full bg-[#181822] border border-[#2C2C3C] text-[10px] font-semibold"
            >
              {emoji} {ids.length}
            </span>
          ))}
        </div>
      )}
    </div>
  );
});

function VoiceBubble({ voiceRef }: { voiceRef: string }) {
  const [src, setSrc] = useState<string | undefined>(voiceRef.startsWith('idb:') ? undefined : voiceRef);
  useEffect(() => {
    if (!voiceRef.startsWith('idb:')) return;
    getMediaBlob(voiceRef).then(setSrc);
  }, [voiceRef]);

  return (
    <div className="flex items-center gap-2">
      <Volume2 className="w-4 h-4 text-[#34D399] shrink-0" />
      {src ? (
        <audio src={src} controls className="h-8 max-w-[200px]" />
      ) : (
        <span className="text-xs text-[#8E8E98]">Preparing audio...</span>
      )}
    </div>
  );
}
