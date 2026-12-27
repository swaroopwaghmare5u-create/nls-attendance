import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, Send, Camera, WifiOff, CheckCircle2, RefreshCw, Sparkles, Moon, Sun, X } from 'lucide-react';
import {
  AppDatabase,
  Assignment,
  AttendanceRecord,
  DailyFeedback,
  DuolingoLog,
  GpsMeta,
  Message,
  NotebookNote,
  RemoteAppConfig,
  SkillRecord,
  Submission,
  TabId,
  User,
} from './types';
import {
  loadDatabase,
  loadSessionUser,
  loadSessionUserId,
  saveDatabase,
  saveSessionUser,
  syncGoogleSheetFeedback,
} from './lib/db';
import {
  batchUpsertToGoogleDrive,
  deleteFromGoogleDrive,
  flushOfflineSyncQueue,
  getGoogleDriveUrl,
  pullFromGoogleDrive,
  pullMessagesFromGoogleDrive,
  saveGoogleDriveUrl,
  testGoogleDriveConnection,
  uploadFileToGoogleDrive,
  upsertToGoogleDrive,
} from './lib/gdriveSync';
import { createBackupSnapshot } from './lib/runtime';
import { canDeleteAssignment } from './lib/security';
import { haptic, nowISTFormatted, todayISO, uid } from './lib/utils';
import { syncEnglishSkillFromNotes } from './lib/notebookSkills';
import {
  clearNotificationConfig,
  consumePendingNotificationAction,
  dmThreadId,
  matchesThreadId,
  requestNotificationPermission,
  showCategorizedNotification,
  syncNativeNotificationConfig,
} from './lib/notifications';
import { NLSWordmark } from './components/NLSLogo';
import { LoginScreen } from './components/LoginScreen';
import { BottomDock } from './components/BottomDock';
import { StudentHome } from './components/StudentHome';
import { ViewSkeleton } from './components/ErrorBoundary';
import type { CameraMode } from './components/GpsCameraOverlay';

// Lazy-load secondary screens & modals to shrink initial JS boot payload
const CourseHub = lazy(() => import('./components/CourseHub').then((m) => ({ default: m.CourseHub })));
const SubmitHub = lazy(() => import('./components/SubmitHub').then((m) => ({ default: m.SubmitHub })));
const AttendanceView = lazy(() => import('./components/AttendanceView').then((m) => ({ default: m.AttendanceView })));
const SkillsModal = lazy(() => import('./components/SkillsView').then((m) => ({ default: m.SkillsModal })));
const ProfileAndCV = lazy(() => import('./components/ProfileAndCV').then((m) => ({ default: m.ProfileAndCV })));
const GpsCameraOverlay = lazy(() => import('./components/GpsCameraOverlay').then((m) => ({ default: m.GpsCameraOverlay })));
const ChatDrawer = lazy(() => import('./components/ChatDrawer').then((m) => ({ default: m.ChatDrawer })));
const FeedbackModal = lazy(() => import('./components/FeedbackModal').then((m) => ({ default: m.FeedbackModal })));
const DuolingoModal = lazy(() => import('./components/DuolingoModal').then((m) => ({ default: m.DuolingoModal })));
const AiBuddyModal = lazy(() => import('./components/AiBuddyModal').then((m) => ({ default: m.AiBuddyModal })));
const NotebookModal = lazy(() => import('./components/NotebookModal').then((m) => ({ default: m.NotebookModal })));
const CvModal = lazy(() => import('./components/CvModal').then((m) => ({ default: m.CvModal })));
const AdminDashboard = lazy(() => import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboard })));

const CURRENT_APP_VERSION = '1.1';

export function App() {
  const [db, setDb] = useState<AppDatabase>(() => loadDatabase());
  const dbRef = useRef(db);
  dbRef.current = db;
  const refreshingRef = useRef(false);
  const [sessionUserId, setSessionUserId] = useState<string | null>(() => loadSessionUserId());
  const [rememberedUser, setRememberedUser] = useState<User | null>(() => loadSessionUser());
  const [driveUrl, setDriveUrl] = useState<string>(() => getGoogleDriveUrl());
  const driveStatus: 'local' | 'live' = driveUrl ? 'live' : 'local';
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('nls_theme_v1') === 'dark';
    } catch {
      return false;
    }
  });

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('nls_theme_v1', next ? 'dark' : 'light');
      } catch {
        // ignore
      }
      document.documentElement.style.background = next ? '#000000' : '#FFFFFF';
      document.body.style.background = next ? '#000000' : '#FFFFFF';
      return next;
    });
  }, []);

  useEffect(() => {
    document.documentElement.style.background = darkMode ? '#000000' : '#FFFFFF';
    document.body.style.background = darkMode ? '#000000' : '#FFFFFF';
  }, [darkMode]);

  const [tab, setTab] = useState<TabId>('home');
  const [courseSubTab, setCourseSubTab] = useState<'syllabus' | 'timetable' | 'pattern'>('syllabus');
  const [online, setOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);

  // Overlays & modals
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraMode, setCameraMode] = useState<CameraMode>('checkin');
  const [dragOffset, setDragOffset] = useState(0);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatThreadId, setChatThreadId] = useState<string | undefined>();
  const [adminRequestedSection, setAdminRequestedSection] = useState<{
    section: 'overview' | 'live' | 'students' | 'assignments' | 'submissions' | 'settings';
    nonce: number;
  }>();
  const [chatBackCount, setChatBackCount] = useState(0);
  const chatBackHandledRef = useRef(false);
  const seenMsgIdsRef = useRef<Set<string> | null>(null);
  const seenAssignIdsRef = useRef<Set<string> | null>(null);
  const seenNoticeIdsRef = useRef<Set<string> | null>(null);
  const notifyFnRef = useRef<((prev: AppDatabase, next: AppDatabase) => void) | null>(null);

  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [duolingoOpen, setDuolingoOpen] = useState(false);
  const [aiBuddyOpen, setAiBuddyOpen] = useState(false);
  const [notebookOpen, setNotebookOpen] = useState(false);
  const [skillsOpen, setSkillsOpen] = useState(false);
  const [cvOpen, setCvOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [submitAssignmentId, setSubmitAssignmentId] = useState<string | undefined>();
  const [cameraForAssignmentId, setCameraForAssignmentId] = useState<string | undefined>();
  const [attachedCameraPhoto, setAttachedCameraPhoto] = useState<{ dataUrl: string; gpsMeta: GpsMeta } | null>(null);
  const [globalToast, setGlobalToast] = useState('');

  // Pull-to-Refresh state (Instagram top-to-bottom swipe)
  const [pullY, setPullY] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  // Unified gesture tracker for horizontal camera swipe AND vertical pull-to-refresh
  const gestureRef = useRef<{
    active: boolean;
    axis: 'none' | 'x' | 'y';
    startX: number;
    startY: number;
    canSwipeCamera: boolean;
    canPullRefresh: boolean;
  }>({
    active: false,
    axis: 'none',
    startX: 0,
    startY: 0,
    canSwipeCamera: false,
    canPullRefresh: false,
  });

  const currentUser: User | undefined = useMemo(() => {
    const live = db.users.find((u) => u.id === sessionUserId);
    if (live) return live;
    if (rememberedUser && (!sessionUserId || rememberedUser.id === sessionUserId)) {
      return rememberedUser;
    }
    return undefined;
  }, [db.users, sessionUserId, rememberedUser]);

  useEffect(() => {
    if (currentUser && !db.users.some((u) => u.id === currentUser.id)) {
      setDb((prev) => {
        if (prev.users.some((u) => u.id === currentUser.id)) return prev;
        const next = { ...prev, users: [...prev.users, currentUser] };
        saveDatabase(next);
        return next;
      });
    }
  }, [currentUser, db.users]);

  const currentBatch = useMemo(
    () => (currentUser ? db.batches.find((b) => b.id === currentUser.batchId) : undefined),
    [db.batches, currentUser]
  );

  const toast = useCallback((msg: string) => {
    setGlobalToast(msg);
    setTimeout(() => setGlobalToast(''), 2800);
  }, []);

  const updateDb = useCallback(
    (updater: (prev: AppDatabase) => AppDatabase) => {
      setDb((prev) => {
        const next = updater(prev);
        saveDatabase(next);

        if (driveUrl) {
          const pushChanged = <T extends { id?: string }>(col: string, oldArr: T[], newArr: T[]) => {
            const oldMap = new Map(oldArr.map((x) => [x.id, JSON.stringify(x)]));
            const changed = newArr.filter((item) => item.id && oldMap.get(item.id) !== JSON.stringify(item));
            if (changed.length === 1) {
              upsertToGoogleDrive(driveUrl, col, changed[0] as any).catch(() => {});
            } else if (changed.length > 1) {
              batchUpsertToGoogleDrive(driveUrl, { [col]: changed }).catch(() => {});
            }
          };
          if (next.batches !== prev.batches) pushChanged('batches', prev.batches, next.batches);
          if (next.users !== prev.users) pushChanged('users', prev.users, next.users);
          if (next.assignments !== prev.assignments) pushChanged('assignments', prev.assignments, next.assignments);
          if (next.submissions !== prev.submissions) pushChanged('submissions', prev.submissions, next.submissions);
          if (next.attendance !== prev.attendance) pushChanged('attendance', prev.attendance, next.attendance);
          if (next.skills !== prev.skills) pushChanged('skills', prev.skills, next.skills);
          if (next.dailyFeedback !== prev.dailyFeedback) pushChanged('dailyFeedback', prev.dailyFeedback, next.dailyFeedback);
          if (next.notices !== prev.notices) pushChanged('notices', prev.notices, next.notices);
          if (next.duolingoLogs !== prev.duolingoLogs) pushChanged('duolingoLogs', prev.duolingoLogs, next.duolingoLogs);
          if (next.notebookNotes !== prev.notebookNotes) pushChanged('notebookNotes', prev.notebookNotes, next.notebookNotes);
          if (next.holidays !== prev.holidays) pushChanged('holidays', prev.holidays || [], next.holidays || []);
          if (next.scheduledEvents !== prev.scheduledEvents) pushChanged('scheduledEvents', prev.scheduledEvents || [], next.scheduledEvents || []);
          if (next.remoteConfig !== prev.remoteConfig) pushChanged('remoteConfig', prev.remoteConfig || [], next.remoteConfig || []);
          if (next.syllabusProgress !== prev.syllabusProgress) {
            batchUpsertToGoogleDrive(driveUrl, { syllabusProgress: next.syllabusProgress }).catch(() => {});
          }
        }
        return next;
      });
    },
    [driveUrl]
  );

  // Pull full latest data (used on app launch AND Instagram pull-to-refresh!)
  const refreshEverything = useCallback(
    async (showToast = false) => {
      if (refreshingRef.current) return;
      refreshingRef.current = true;
      setRefreshing(true);
      try {
        if (driveUrl && navigator.onLine) {
          await flushOfflineSyncQueue(driveUrl).catch(() => {});
          const remote = await pullFromGoogleDrive(driveUrl, { bypassCache: showToast });
          if (remote) {
            setDb((prev) => {
              const mergeById = <T extends { id?: string }>(localArr: T[], remoteArr?: T[]): T[] => {
                if (!Array.isArray(remoteArr) || remoteArr.length === 0) return localArr;
                const map = new Map<string, T>();
                for (const item of localArr) if (item.id) map.set(item.id, item);
                for (const item of remoteArr) if (item.id) map.set(item.id, item);
                return Array.from(map.values());
              };
              const mergeSyllabusProgress = (
                localArr: AppDatabase['syllabusProgress'],
                remoteArr?: AppDatabase['syllabusProgress']
              ) => {
                if (!Array.isArray(remoteArr) || remoteArr.length === 0) return localArr;
                const map = new Map<string, AppDatabase['syllabusProgress'][number]>();
                for (const item of localArr) {
                  map.set(`${item.studentId}_${item.subModuleId}`, item);
                }
                for (const item of remoteArr) {
                  const key = `${item.studentId}_${item.subModuleId}`;
                  const existing = map.get(key);
                  if (!existing || (item.updatedAt || '') >= (existing.updatedAt || '')) {
                    map.set(key, item);
                  }
                }
                return Array.from(map.values());
              };
              const remoteCfgArr: RemoteAppConfig[] = Array.isArray(remote.remoteConfig)
                ? remote.remoteConfig
                : prev.remoteConfig || [];
              const globalCfg = remoteCfgArr.find((c) => c.id === 'global');

              const merged: AppDatabase = {
                ...prev,
                batches: mergeById(prev.batches, remote.batches),
                users: mergeById(prev.users, remote.users),
                assignments: mergeById(prev.assignments, remote.assignments),
                submissions: mergeById(prev.submissions, remote.submissions),
                attendance: mergeById(prev.attendance, remote.attendance),
                skills: mergeById(prev.skills, remote.skills),
                messages: mergeById(prev.messages, remote.messages).sort((a, b) => a.timestamp.localeCompare(b.timestamp)),
                dailyFeedback: mergeById(prev.dailyFeedback, remote.dailyFeedback),
                notices: mergeById(prev.notices, remote.notices),
                syllabusProgress: mergeSyllabusProgress(prev.syllabusProgress, remote.syllabusProgress),
                duolingoLogs: mergeById(prev.duolingoLogs, remote.duolingoLogs),
                notebookNotes: mergeById(prev.notebookNotes || [], remote.notebookNotes),
                holidays: mergeById(prev.holidays || [], remote.holidays),
                scheduledEvents: mergeById(prev.scheduledEvents || [], remote.scheduledEvents),
                remoteConfig: remoteCfgArr,
                settings: globalCfg
                  ? {
                      ...prev.settings,
                      geminiApiKey: globalCfg.geminiApiKeys || prev.settings.geminiApiKey,
                      googleFormUrl: globalCfg.googleFormUrl || prev.settings.googleFormUrl,
                      googleSheetJsonUrl: globalCfg.googleSheetJsonUrl || prev.settings.googleSheetJsonUrl,
                      announcementBanner: globalCfg.announcementBanner ?? prev.settings.announcementBanner,
                      latestAppVersion: globalCfg.latestAppVersion ?? prev.settings.latestAppVersion,
                      updateUrl: globalCfg.updateUrl ?? prev.settings.updateUrl,
                    }
                  : prev.settings,
              };
              saveDatabase(merged);
              notifyFnRef.current?.(prev, merged);
              return merged;
            });
          }
        }
        if (navigator.onLine) {
          // ALWAYS read latest snapshot via dbRef and merge ONLY dailyFeedback + settings
          // so Google Sheet sync can NEVER overwrite/wipe students, messages, or attendance!
          const { nextDb: sheetDb } = await syncGoogleSheetFeedback(dbRef.current);
          setDb((prev) => {
            const fbMap = new Map(prev.dailyFeedback.map((f) => [f.id, f]));
            for (const f of sheetDb.dailyFeedback) fbMap.set(f.id, f);
            const merged: AppDatabase = {
              ...prev,
              dailyFeedback: Array.from(fbMap.values()),
              settings: {
                ...prev.settings,
                lastSyncAt: sheetDb.settings.lastSyncAt,
                lastSyncStatus: sheetDb.settings.lastSyncStatus,
              },
            };
            saveDatabase(merged);
            return merged;
          });
        }
        if (showToast) {
          haptic(12);
          toast(navigator.onLine ? 'Everything refreshed!' : 'Offline — showing saved data');
        }
      } finally {
        refreshingRef.current = false;
        setRefreshing(false);
        setPullY(0);
      }
    },
    [driveUrl, toast]
  );

  // Request Android 13+ / Web notification permission & keep background sync config fresh
  useEffect(() => {
    if (!currentUser) {
      seenMsgIdsRef.current = null;
      seenAssignIdsRef.current = null;
      seenNoticeIdsRef.current = null;
      return;
    }
    requestNotificationPermission().catch(() => {});
  }, [currentUser?.id]);

  // Seed seen IDs once on login and keep native Android background poller synced
  useEffect(() => {
    if (!currentUser) return;
    if (!seenMsgIdsRef.current) {
      seenMsgIdsRef.current = new Set(db.messages.map((m) => m.id));
    }
    if (!seenAssignIdsRef.current) {
      seenAssignIdsRef.current = new Set(db.assignments.map((a) => a.id));
    }
    if (!seenNoticeIdsRef.current) {
      seenNoticeIdsRef.current = new Set(db.notices.map((n) => n.id));
    }
    const today = todayISO();
    const myTodayAtt = db.attendance.find((a) => a.studentId === currentUser.id && a.date === today);
    const lastCheckInDate =
      myTodayAtt && (myTodayAtt.status === 'present' || myTodayAtt.status === 'late') ? today : '';
    const lastCheckOutDate = myTodayAtt?.timeOut ? today : '';
    const holidayDates = (db.holidays || [])
      .filter((h) => h.batchIds.includes('all') || h.batchIds.includes(currentUser.batchId))
      .map((h) => h.date);

    syncNativeNotificationConfig({
      driveUrl,
      userId: currentUser.id,
      role: currentUser.role,
      batchId: currentUser.batchId || '',
      batchName: currentBatch?.name || '',
      lastCheckInDate,
      lastCheckOutDate,
      holidayDates,
      msgIds: db.messages.map((m) => m.id),
      assignIds: db.assignments.map((a) => a.id),
      noticeIds: db.notices.map((n) => n.id),
    }).catch(() => {});
  }, [
    currentUser,
    currentBatch?.name,
    driveUrl,
    db.messages.length,
    db.assignments.length,
    db.notices.length,
    db.attendance,
    db.holidays,
  ]);

  // Handle tapping an Android notification or alarm full-screen alert
  const applyNotificationAction = useCallback(async () => {
    if (!currentUser) return;
    const action = await consumePendingNotificationAction();
    if (!action?.hasAction) return;
    if (action.threadId) {
      setChatThreadId(action.threadId);
      setChatOpen(true);
    } else if (action.target === 'checkin' && currentUser.role === 'student') {
      setTab('home');
      setCameraMode('checkin');
      setCameraForAssignmentId(undefined);
      setCameraOpen(true);
    } else if (action.target === 'checkout' && currentUser.role === 'student') {
      setTab('home');
      setCameraMode('checkout');
      setCameraForAssignmentId(undefined);
      setCameraOpen(true);
    } else if (action.target === 'live' && currentUser.role === 'admin') {
      setAdminRequestedSection({ section: 'live', nonce: Date.now() });
    } else if (action.target === 'feedback' && currentUser.role === 'student') {
      setFeedbackOpen(true);
    } else if (action.target === 'alerts') {
      setAlertsOpen(true);
    } else if (action.target === 'home') {
      setTab('home');
    }
  }, [currentUser]);

  useEffect(() => {
    applyNotificationAction().catch(() => {});
    let handle: { remove: () => void } | undefined;
    import('@capacitor/app')
      .then(({ App: CapApp }) => {
        CapApp.addListener('appStateChange', ({ isActive }) => {
          if (isActive) applyNotificationAction().catch(() => {});
        }).then((h) => {
          handle = h;
        });
      })
      .catch(() => {});
    return () => {
      handle?.remove?.();
    };
  }, [applyNotificationAction]);

  // Auto-pull on launch
  useEffect(() => {
    if (!driveUrl || !online) return;
    refreshEverything(false).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [driveUrl, online]);

  // Notify on genuinely new messages/assignments/notices arriving via sync
  const fireNewItemNotifications = useCallback(
    (prev: AppDatabase, next: AppDatabase) => {
      if (!currentUser) return;
      const msgSet = seenMsgIdsRef.current || new Set(prev.messages.map((m) => m.id));
      for (const m of next.messages) {
        if (msgSet.has(m.id)) continue;
        msgSet.add(m.id);
        if (m.senderId === currentUser.id) continue;
        const forMe =
          currentUser.role === 'admin'
            ? m.receiverId === currentUser.id
            : m.receiverId === currentUser.id ||
              m.threadId === `batch:${currentUser.batchId}` ||
              m.threadId === 'batch:all';
        if (!forMe) continue;
        const senderName = next.users.find((u) => u.id === m.senderId)?.name || 'NLS';
        const body = m.text || m.fileName || 'Sent an attachment';
        const isAttAlert =
          body.startsWith('Late Check-In Alert') ||
          body.startsWith('Early Check-Out Alert') ||
          body.startsWith('Late / Leave Notice');
        // Suppress banner only if user is actively looking inside that exact open thread
        if (chatOpen && chatThreadId && m.threadId === chatThreadId && !document.hidden) continue;
        showCategorizedNotification({
          category: isAttAlert ? 'attendance' : 'chat',
          title: isAttAlert
            ? `⏰ ${body.startsWith('Early') ? 'Early Check-Out' : 'Late / Leave Alert'}`
            : m.threadId.startsWith('batch:')
            ? `📢 ${senderName}`
            : `💬 ${senderName}`,
          body,
          threadId: m.threadId,
          target: isAttAlert ? 'live' : 'chat',
        }).catch(() => {});
      }
      seenMsgIdsRef.current = msgSet;

      if (currentUser.role === 'student') {
        const assignSet = seenAssignIdsRef.current || new Set(prev.assignments.map((a) => a.id));
        for (const a of next.assignments) {
          if (assignSet.has(a.id)) continue;
          assignSet.add(a.id);
          if (!a.batchIds.includes(currentUser.batchId) && !a.batchIds.includes('all')) continue;
          showCategorizedNotification({
            category: 'assignment',
            title: `📝 New Assignment: ${a.title}`,
            body: a.description || 'Tap to view and submit your work.',
            target: 'home',
          }).catch(() => {});
        }
        seenAssignIdsRef.current = assignSet;

        const noticeSet = seenNoticeIdsRef.current || new Set(prev.notices.map((n) => n.id));
        for (const n of next.notices) {
          if (noticeSet.has(n.id)) continue;
          noticeSet.add(n.id);
          if (!n.batchIds.includes(currentUser.batchId) && !n.batchIds.includes('all')) continue;
          showCategorizedNotification({
            category: 'notice',
            title: `📢 ${n.title}`,
            body: n.body || 'New event / notice posted by your trainer.',
            target: 'alerts',
          }).catch(() => {});
        }
        seenNoticeIdsRef.current = noticeSet;
      }
    },
    [currentUser, chatOpen, chatThreadId]
  );

  // Keep ref in sync so refreshEverything can also trigger categorized notifications
  useEffect(() => {
    notifyFnRef.current = fireNewItemNotifications;
  }, [fireNewItemNotifications]);

  // Fast 2.5-second chat polling when Messages drawer is open (12s background)
  useEffect(() => {
    if (!driveUrl || !online || !currentUser) return;
    const ms = chatOpen ? 2500 : 12000;
    const timer = window.setInterval(async () => {
      const msgs = await pullMessagesFromGoogleDrive(driveUrl);
      if (!msgs) return;
      setDb((prev) => {
        const prevSig = `${prev.messages.length}:${prev.messages.map((m) => (m.read ? '1' : '0')).join('')}:${prev.messages[prev.messages.length - 1]?.id || ''}`;
        const nextSig = `${msgs.length}:${msgs.map((m) => (m.read ? '1' : '0')).join('')}:${msgs[msgs.length - 1]?.id || ''}`;
        if (prevSig === nextSig) {
          return prev;
        }
        const byId = new Map<string, Message>();
        for (const m of prev.messages) byId.set(m.id, m);
        for (const m of msgs) byId.set(m.id, m);
        const merged = Array.from(byId.values()).sort((a, b) => a.timestamp.localeCompare(b.timestamp));
        const next = { ...prev, messages: merged };
        saveDatabase(next);
        fireNewItemNotifications(prev, next);
        return next;
      });
    }, ms);
    return () => clearInterval(timer);
  }, [driveUrl, online, chatOpen, currentUser, fireNewItemNotifications]);

  // ---------------------------------------------------------------------------
  // ROCK-SOLID BACK BUTTON HANDLER (Native Android APK + Web/iPhone Browser)
  // ---------------------------------------------------------------------------
  const anyOverlayOpen =
    cameraOpen || chatOpen || feedbackOpen || duolingoOpen || aiBuddyOpen || notebookOpen || skillsOpen || cvOpen || alertsOpen;

  const handleBackStep = useCallback((): boolean => {
    if (cameraOpen) {
      setCameraOpen(false);
      return true;
    }
    if (chatOpen) {
      chatBackHandledRef.current = false;
      setChatBackCount((c) => c + 1);
      // Let ChatDrawer claim Back first if user is inside a thread or lightbox
      setTimeout(() => {
        if (!chatBackHandledRef.current) {
          setChatOpen(false);
        }
      }, 20);
      return true;
    }
    if (cvOpen) {
      setCvOpen(false);
      return true;
    }
    if (feedbackOpen) {
      setFeedbackOpen(false);
      return true;
    }
    if (duolingoOpen) {
      setDuolingoOpen(false);
      return true;
    }
    if (aiBuddyOpen) {
      setAiBuddyOpen(false);
      return true;
    }
    if (notebookOpen) {
      setNotebookOpen(false);
      return true;
    }
    if (skillsOpen) {
      setSkillsOpen(false);
      return true;
    }
    if (alertsOpen) {
      setAlertsOpen(false);
      return true;
    }
    if (currentUser && currentUser.role === 'student' && tab !== 'home') {
      setTab('home');
      return true;
    }
    return false;
  }, [cameraOpen, chatOpen, cvOpen, feedbackOpen, duolingoOpen, aiBuddyOpen, notebookOpen, skillsOpen, alertsOpen, currentUser, tab]);

  // Push browser history state when entering a modal or non-home tab so web Back works too
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (anyOverlayOpen || tab !== 'home') {
      window.history.pushState({ nls: true }, '');
    }
  }, [anyOverlayOpen, tab]);

  useEffect(() => {
    const onPopState = () => {
      handleBackStep();
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [handleBackStep]);

  // Native Capacitor Android Hardware / Gesture Back Button
  const backStepRef = useRef(handleBackStep);
  backStepRef.current = handleBackStep;

  useEffect(() => {
    let listenerHandle: any = null;
    let active = true;
    import('@capacitor/app')
      .then(({ App: CapApp }) => {
        if (!active) return;
        CapApp.addListener('backButton', () => {
          const handled = backStepRef.current();
          if (!handled) {
            CapApp.minimizeApp().catch(() => CapApp.exitApp());
          }
        }).then((handle) => {
          if (active) listenerHandle = handle;
          else handle.remove();
        });
      })
      .catch(() => {
        // running on web/desktop browser without native Capacitor bridge
      });
    return () => {
      active = false;
      listenerHandle?.remove?.();
    };
  }, []);

  useEffect(() => {
    const splash = document.getElementById('boot-splash');
    if (splash) {
      splash.classList.add('hidden');
      setTimeout(() => splash.remove(), 320);
    }
  }, []);

  useEffect(() => {
    const onOnline = () => {
      setOnline(true);
      if (driveUrl) flushOfflineSyncQueue(driveUrl).catch(() => {});
    };
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [driveUrl]);

  // Automated daily local backup snapshot (enables instant rollback if anything breaks)
  useEffect(() => {
    const today = todayISO();
    const key = 'nls_last_auto_backup_day';
    try {
      if (localStorage.getItem(key) !== today) {
        createBackupSnapshot(dbRef.current, `Auto ${today}`);
        localStorage.setItem(key, today);
      }
    } catch {
      // ignore
    }
  }, []);

  const runSync = useCallback(async (): Promise<number> => {
    const { nextDb: sheetDb, syncedCount } = await syncGoogleSheetFeedback(dbRef.current);
    setDb((prev) => {
      const fbMap = new Map(prev.dailyFeedback.map((f) => [f.id, f]));
      for (const f of sheetDb.dailyFeedback) fbMap.set(f.id, f);
      const merged: AppDatabase = {
        ...prev,
        dailyFeedback: Array.from(fbMap.values()),
        settings: {
          ...prev.settings,
          lastSyncAt: sheetDb.settings.lastSyncAt,
          lastSyncStatus: sheetDb.settings.lastSyncStatus,
        },
      };
      saveDatabase(merged);
      return merged;
    });
    return syncedCount;
  }, []);

  const handleLogin = (user: User) => {
    setSessionUserId(user.id);
    setRememberedUser(user);
    saveSessionUser(user);
    setTab('home');
  };

  const handleRegisterUser = (user: User, skills?: SkillRecord[]) => {
    updateDb((prev) => ({
      ...prev,
      users: [...prev.users, user],
      skills: skills ? [...prev.skills, ...skills] : prev.skills,
      batches:
        user.role === 'admin'
          ? prev.batches.map((b) => (b.trainerId ? b : { ...b, trainerId: user.id }))
          : prev.batches,
    }));
    handleLogin(user);
    toast(`Welcome, ${user.name}! Your account is ready.`);
  };

  const handleConnectDrive = async (url: string): Promise<{ ok: boolean; message: string }> => {
    const res = await testGoogleDriveConnection(url);
    if (res.ok) {
      saveGoogleDriveUrl(url);
      setDriveUrl(url);
      await batchUpsertToGoogleDrive(url, {
        batches: db.batches,
        users: db.users,
        assignments: db.assignments,
        notices: db.notices,
      }).catch(() => {});
    }
    return res;
  };

  const handleDisconnectDrive = () => {
    saveGoogleDriveUrl('');
    setDriveUrl('');
  };

  const handleLogout = () => {
    clearNotificationConfig().catch(() => {});
    setSessionUserId(null);
    setRememberedUser(null);
    saveSessionUser(null);
    setCameraOpen(false);
    setChatOpen(false);
  };

  const openCamera = (mode: CameraMode, assignmentId?: string) => {
    setCameraMode(mode);
    setCameraForAssignmentId(assignmentId);
    setCameraOpen(true);
  };

  // ---------------------------------------------------------------------------
  // UNIFIED TOUCH GESTURES:
  // 1) Swipe RIGHT anywhere on Home (outside horizontal strips) -> GPS Camera
  // 2) Swipe DOWN from top (scrollY <= 2) -> Instagram Pull-to-Refresh
  // ---------------------------------------------------------------------------
  const onTouchStart = (e: React.TouchEvent) => {
    if (!currentUser || anyOverlayOpen) return;
    const t = e.touches[0];
    const target = e.target as HTMLElement | null;
    const inHScroll = Boolean(target?.closest('.no-scrollbar, input, textarea, select, button[role="slider"]'));

    const canSwipeCamera = currentUser.role === 'student' && tab === 'home' && !inHScroll;
    const canSwipeChat = tab === 'home' && !inHScroll;
    const canPullRefresh = window.scrollY <= 2 && !inHScroll && !refreshing;

    gestureRef.current = {
      active: canSwipeCamera || canSwipeChat || canPullRefresh,
      axis: 'none',
      startX: t.clientX,
      startY: t.clientY,
      canSwipeCamera,
      canPullRefresh,
    };
  };

  const onTouchMove = (e: React.TouchEvent) => {
    const g = gestureRef.current;
    if (!g.active) return;
    const t = e.touches[0];
    const dx = t.clientX - g.startX;
    const dy = t.clientY - g.startY;

    if (g.axis === 'none') {
      if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
      if (g.canSwipeCamera && dx > 12 && dx > Math.abs(dy) * 1.25) {
        g.axis = 'x';
      } else if (tab === 'home' && dx < -18 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        // Instagram Swipe LEFT on Home -> open Messages/Chat immediately!
        g.active = false;
        haptic(12);
        setChatThreadId(undefined);
        setChatOpen(true);
        return;
      } else if (g.canPullRefresh && dy > 12 && dy > Math.abs(dx) * 1.25 && window.scrollY <= 2) {
        g.axis = 'y';
      } else {
        g.active = false;
        return;
      }
    }

    if (g.axis === 'x' && dx > 0) {
      setDragOffset(Math.min(window.innerWidth, dx));
    } else if (g.axis === 'y' && dy > 0) {
      setPullY(Math.min(92, dy * 0.62));
    }
  };

  const onTouchEnd = () => {
    const g = gestureRef.current;
    if (!g.active) return;
    gestureRef.current.active = false;

    if (g.axis === 'x') {
      if (dragOffset > 78) {
        const today = todayISO();
        const todayAtt = db.attendance.find((a) => a.studentId === currentUser?.id && a.date === today);
        openCamera(todayAtt?.timeIn && !todayAtt.timeOut ? 'checkout' : 'checkin');
        haptic(14);
      }
      setDragOffset(0);
    } else if (g.axis === 'y') {
      if (pullY >= 56) {
        setPullY(52);
        refreshEverything(true);
      } else {
        setPullY(0);
      }
    }
    gestureRef.current.axis = 'none';
  };

  const unreadCount = useMemo(() => {
    if (!currentUser) return 0;
    return db.messages.filter((m) => {
      if (m.read || m.senderId === currentUser.id) return false;
      if (currentUser.role === 'admin') return m.receiverId === currentUser.id;
      return m.threadId === `batch:${currentUser.batchId}` || m.threadId === 'batch:all' || m.receiverId === currentUser.id;
    }).length;
  }, [db.messages, currentUser]);

  const pendingAssignCount = useMemo(() => {
    if (!currentUser || currentUser.role !== 'student') return 0;
    const mine = db.assignments.filter((a) => a.batchIds.includes(currentUser.batchId) || a.batchIds.includes('all'));
    return mine.filter((a) => !db.submissions.some((s) => s.assignmentId === a.id && s.studentId === currentUser.id && s.status !== 'retry')).length;
  }, [db.assignments, db.submissions, currentUser]);

  // INSTANT optimistic Check-In: updates UI in <50ms, uploads photo to Drive in background!
  const handleMarkCheckIn = (
    dataUrl: string,
    gps: GpsMeta,
    lateInfo?: { reason: string; lateMinutes: number }
  ) => {
    if (!currentUser) return;
    const today = todayISO();
    const ist = nowISTFormatted(new Date(gps.capturedAt));
    const timeStr = ist.timeStr.replace(' IST', '');
    const recordId = dbRef.current.attendance.find((a) => a.studentId === currentUser.id && a.date === today)?.id || uid('att');

    // 1. Update UI immediately using compressed photo
    updateDb((prev) => {
      const idx = prev.attendance.findIndex((a) => a.studentId === currentUser.id && a.date === today);
      const next = [...prev.attendance];
      const existing = idx >= 0 ? next[idx] : undefined;
      const isLate = Boolean(lateInfo?.reason);
      const rec: AttendanceRecord = {
        id: existing?.id || recordId,
        studentId: currentUser.id,
        batchId: currentUser.batchId,
        date: today,
        status: isLate ? 'late' : 'present',
        photoUrl: dataUrl,
        gpsLocation: `${gps.lat}, ${gps.lng}`,
        stationName: gps.stationName,
        timeIn: timeStr,
        checkOutPhotoUrl: existing?.checkOutPhotoUrl,
        timeOut: existing?.timeOut,
        hoursLogged: existing?.hoursLogged || 2.5,
        lateMinutes: lateInfo?.lateMinutes,
        reason: isLate ? `Late (${lateInfo!.lateMinutes}m): ${lateInfo!.reason}` : existing?.reason,
        earlyLeave: existing?.earlyLeave,
        earlyLeaveReason: existing?.earlyLeaveReason,
        earlyLeaveParentPhone: existing?.earlyLeaveParentPhone,
        source: 'live_camera',
      };
      if (idx >= 0) next[idx] = rec;
      else next.unshift(rec);

      const nextMsgs = [...prev.messages];
      if (isLate) {
        const batchObj = prev.batches.find((b) => b.id === currentUser.batchId);
        const trainer =
          prev.users.find((u) => u.id === batchObj?.trainerId) ||
          prev.users.find((u) => u.role === 'admin');
        if (trainer) {
          const msg: Message = {
            id: uid('msg'),
            threadId: dmThreadId(trainer.id, currentUser.id),
            senderId: currentUser.id,
            receiverId: trainer.id,
            batchId: currentUser.batchId,
            text: `Late Check-In Alert — ${currentUser.name} (${batchObj?.name || 'Batch'}) checked in at ${timeStr} (${lateInfo!.lateMinutes} min late). Reason: ${lateInfo!.reason}. Location: ${gps.address || gps.stationName}.`,
            read: false,
            deliveryStatus: 'sent',
            timestamp: new Date().toISOString(),
          };
          nextMsgs.push(msg);
          if (driveUrl) upsertToGoogleDrive(driveUrl, 'messages', msg).catch(() => {});
        }
      }
      return { ...prev, attendance: next, messages: nextMsgs };
    });

    toast(lateInfo?.reason ? 'Marked Late & Trainer notified!' : 'Check-In done! Syncing photo...');

    // 2. Upload photo silently in the background & swap in Drive URL when finished
    if (driveUrl && navigator.onLine) {
      uploadFileToGoogleDrive(
        driveUrl,
        dataUrl,
        'attendance_photos',
        `IN_${currentUser.rollNo}_${today}.jpg`
      )
        .then((uploaded) => {
          if (!uploaded.inDrive) return;
          updateDb((prev) => ({
            ...prev,
            attendance: prev.attendance.map((a) =>
              a.id === recordId ? { ...a, photoUrl: uploaded.url } : a
            ),
          }));
        })
        .catch(() => {});
    }
  };

  // INSTANT optimistic Check-Out: updates UI in <50ms, uploads photo to Drive in background!
  const handleMarkCheckOut = (
    dataUrl: string,
    gps: GpsMeta,
    earlyInfo?: { reason: string; earlyMinutes: number; parentPhone: string }
  ) => {
    if (!currentUser) return;
    const today = todayISO();
    const ist = nowISTFormatted(new Date(gps.capturedAt));
    const timeStr = ist.timeStr.replace(' IST', '');
    const recordId = dbRef.current.attendance.find((a) => a.studentId === currentUser.id && a.date === today)?.id || uid('att');

    // 1. Update UI immediately using compressed photo
    updateDb((prev) => {
      const idx = prev.attendance.findIndex((a) => a.studentId === currentUser.id && a.date === today);
      const next = [...prev.attendance];
      const existing = idx >= 0 ? next[idx] : undefined;
      const isEarly = Boolean(earlyInfo?.reason);
      const rec: AttendanceRecord = {
        id: existing?.id || recordId,
        studentId: currentUser.id,
        batchId: currentUser.batchId,
        date: today,
        status: existing?.status || 'present',
        photoUrl: existing?.photoUrl,
        gpsLocation: existing?.gpsLocation || `${gps.lat}, ${gps.lng}`,
        stationName: existing?.stationName || gps.stationName,
        timeIn: existing?.timeIn,
        checkOutPhotoUrl: dataUrl,
        checkOutGps: `${gps.lat}, ${gps.lng}`,
        checkOutStation: gps.stationName,
        timeOut: timeStr,
        hoursLogged: existing?.hoursLogged || 2.5,
        lateMinutes: existing?.lateMinutes,
        reason: existing?.reason,
        earlyLeave: isEarly ? true : existing?.earlyLeave,
        earlyLeaveReason: isEarly
          ? `${earlyInfo!.earlyMinutes}m early (${timeStr}): ${earlyInfo!.reason}`
          : existing?.earlyLeaveReason,
        earlyLeaveParentPhone: isEarly ? earlyInfo!.parentPhone : existing?.earlyLeaveParentPhone,
        source: 'live_camera',
      };
      if (idx >= 0) next[idx] = rec;
      else next.unshift(rec);

      const nextMsgs = [...prev.messages];
      if (isEarly) {
        const batchObj = prev.batches.find((b) => b.id === currentUser.batchId);
        const trainer =
          prev.users.find((u) => u.id === batchObj?.trainerId) ||
          prev.users.find((u) => u.role === 'admin');
        if (trainer) {
          const msg: Message = {
            id: uid('msg'),
            threadId: dmThreadId(trainer.id, currentUser.id),
            senderId: currentUser.id,
            receiverId: trainer.id,
            batchId: currentUser.batchId,
            text: `Early Check-Out Alert — ${currentUser.name} (${batchObj?.name || 'Batch'}) left early at ${timeStr} (${earlyInfo!.earlyMinutes} min before end time). Reason: ${earlyInfo!.reason}. Parent Phone: ${earlyInfo!.parentPhone}. Location: ${gps.address || gps.stationName}.`,
            read: false,
            deliveryStatus: 'sent',
            timestamp: new Date().toISOString(),
          };
          nextMsgs.push(msg);
          if (driveUrl) upsertToGoogleDrive(driveUrl, 'messages', msg).catch(() => {});
        }
      }
      return { ...prev, attendance: next, messages: nextMsgs };
    });

    toast(earlyInfo?.reason ? 'Early Check-Out saved & Trainer notified!' : 'Check-Out done! Syncing photo...');

    // 2. Upload photo silently in the background & swap in Drive URL when finished
    if (driveUrl && navigator.onLine) {
      uploadFileToGoogleDrive(
        driveUrl,
        dataUrl,
        'attendance_photos',
        `OUT_${currentUser.rollNo}_${today}.jpg`
      )
        .then((uploaded) => {
          if (!uploaded.inDrive) return;
          updateDb((prev) => ({
            ...prev,
            attendance: prev.attendance.map((a) =>
              a.id === recordId ? { ...a, checkOutPhotoUrl: uploaded.url } : a
            ),
          }));
        })
        .catch(() => {});
    }
  };

  const handleAttachCameraPhoto = (dataUrl: string, gps: GpsMeta) => {
    setAttachedCameraPhoto({ dataUrl, gpsMeta: gps });
    if (cameraForAssignmentId) setSubmitAssignmentId(cameraForAssignmentId);
    setCameraForAssignmentId(undefined);
    setTab('submit');
    toast('GPS photo attached — ready to submit!');
  };

  const handleSubmitWork = (sub: Submission) => {
    updateDb((prev) => {
      const idx = prev.submissions.findIndex((s) => s.assignmentId === sub.assignmentId && s.studentId === sub.studentId);
      const next = [...prev.submissions];
      if (idx >= 0) next[idx] = sub;
      else next.unshift(sub);
      return { ...prev, submissions: next };
    });
  };

  const handleMarkReadUnderstood = (assignment: Assignment, understood: boolean) => {
    if (!currentUser) return;
    const nowIso = new Date().toISOString();
    updateDb((prev) => {
      const idx = prev.submissions.findIndex((s) => s.assignmentId === assignment.id && s.studentId === currentUser.id);
      const existing = idx >= 0 ? prev.submissions[idx] : undefined;
      const nextSub: Submission = {
        id: existing?.id || uid('s'),
        assignmentId: assignment.id,
        studentId: currentUser.id,
        textAnswer: understood ? 'Marked as Read & Fully Understood' : existing?.understood ? 'Marked as Read & Fully Understood' : 'Marked as Read',
        status: 'checked',
        understood: understood || Boolean(existing?.understood),
        readCompletedAt: existing?.readCompletedAt || nowIso,
        submittedAt: nowIso,
      };
      const next = [...prev.submissions];
      if (idx >= 0) next[idx] = nextSub;
      else next.unshift(nextSub);
      return { ...prev, submissions: next };
    });
    toast(understood ? 'Marked Fully Understood ✓' : 'Marked as Read ✓');
  };

  const handleMarkLeave = (rec: AttendanceRecord, reason: string) => {
    if (!currentUser) return;
    updateDb((prev) => {
      const idx = prev.attendance.findIndex((a) => a.studentId === rec.studentId && a.date === rec.date);
      const nextAtt = [...prev.attendance];
      if (idx >= 0) nextAtt[idx] = rec;
      else nextAtt.unshift(rec);
      const nextMsgs = [...prev.messages];
      const batchObj = prev.batches.find((b) => b.id === currentUser.batchId);
      const trainer =
        prev.users.find((u) => u.id === batchObj?.trainerId) ||
        prev.users.find((u) => u.role === 'admin');
      if (trainer) {
        const msg: Message = {
          id: uid('m'),
          threadId: dmThreadId(currentUser.id, trainer.id),
          senderId: currentUser.id,
          receiverId: trainer.id,
          batchId: currentUser.batchId,
          text: `Late / Leave Notice (${rec.date}): ${reason}`,
          deliveryStatus: 'sent',
          read: false,
          timestamp: new Date().toISOString(),
        };
        nextMsgs.push(msg);
        upsertToGoogleDrive(driveUrl, 'messages', msg).catch(() => {});
      }
      return { ...prev, attendance: nextAtt, messages: nextMsgs };
    });
    toast('Sent to Trainer! Take care.');
  };

  const handleSaveNotebookNote = useCallback(
    (note: NotebookNote) => {
      updateDb((prev) => {
        const list = prev.notebookNotes || [];
        const idx = list.findIndex((n) => n.id === note.id);
        const nextNotes = [...list];
        if (idx >= 0) nextNotes[idx] = note;
        else nextNotes.unshift(note);
        nextNotes.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));

        const student = prev.users.find((u) => u.id === note.studentId);
        const batch = student ? prev.batches.find((b) => b.id === student.batchId) : undefined;
        const stream = batch?.stream === 'Logistics' ? 'Logistics' : 'ITES';
        const studentNotes = nextNotes.filter((n) => n.studentId === note.studentId);
        const nextSkills = syncEnglishSkillFromNotes(
          prev.skills,
          note.studentId,
          stream,
          student?.startDate || todayISO(),
          studentNotes
        );
        return { ...prev, notebookNotes: nextNotes, skills: nextSkills };
      });
    },
    [updateDb]
  );

  const handleSaveFeedback = (entry: DailyFeedback) => {
    updateDb((prev) => {
      const idx = prev.dailyFeedback.findIndex((f) => f.studentId === entry.studentId && f.date === entry.date);
      const next = [...prev.dailyFeedback];
      if (idx >= 0) next[idx] = entry;
      else next.unshift(entry);
      return { ...prev, dailyFeedback: next };
    });
  };

  const handleToggleSyllabusProgress = (subModuleId: string, field: 'completed' | 'understood') => {
    if (!currentUser) return;
    const nowIso = new Date().toISOString();
    updateDb((prev) => {
      const idx = prev.syllabusProgress.findIndex((p) => p.studentId === currentUser.id && p.subModuleId === subModuleId);
      const next = [...prev.syllabusProgress];
      if (idx >= 0) {
        const cur = next[idx];
        const nextVal = !cur[field];
        next[idx] = {
          ...cur,
          [field]: nextVal,
          completed: field === 'understood' && nextVal ? true : field === 'completed' ? nextVal : cur.completed,
          updatedAt: nowIso,
        };
      } else {
        next.push({
          studentId: currentUser.id,
          subModuleId,
          completed: true,
          understood: field === 'understood',
          updatedAt: nowIso,
        });
      }
      return { ...prev, syllabusProgress: next };
    });
  };

  const handleSaveDuolingoLog = (log: DuolingoLog) => {
    updateDb((prev) => {
      const idx = prev.duolingoLogs.findIndex((l) => l.studentId === log.studentId && l.date === log.date);
      const next = [...prev.duolingoLogs];
      if (idx >= 0) next[idx] = log;
      else next.unshift(log);
      return { ...prev, duolingoLogs: next };
    });
  };

  const handleSendMessage = useCallback(
    (msg: Message) => {
      const optimistic: Message = { ...msg, deliveryStatus: msg.imageUrl?.startsWith('data:') || msg.fileUrl?.startsWith('data:') ? 'sending' : 'sent' };
      setDb((prev) => {
        const next = { ...prev, messages: [...prev.messages, optimistic] };
        saveDatabase(next);
        return next;
      });
      if (driveUrl && !msg.imageUrl?.startsWith('data:') && !msg.fileUrl?.startsWith('data:')) {
        upsertToGoogleDrive(driveUrl, 'messages', optimistic).catch(() => {});
      }
    },
    [driveUrl]
  );

  const handleDeleteAssignment = useCallback(
    (assignmentId: string) => {
      if (!canDeleteAssignment(currentUser)) return;
      updateDb((prev) => ({
        ...prev,
        assignments: prev.assignments.filter((a) => a.id !== assignmentId),
      }));
      if (driveUrl) deleteFromGoogleDrive(driveUrl, 'assignments', assignmentId).catch(() => {});
    },
    [currentUser, updateDb, driveUrl]
  );

  const handleDeleteHoliday = useCallback(
    (holidayId: string) => {
      updateDb((prev) => ({
        ...prev,
        holidays: (prev.holidays || []).filter((h) => h.id !== holidayId),
      }));
      if (driveUrl) deleteFromGoogleDrive(driveUrl, 'holidays', holidayId).catch(() => {});
    },
    [updateDb, driveUrl]
  );

  const handleDeleteScheduledEvent = useCallback(
    (eventId: string) => {
      updateDb((prev) => ({
        ...prev,
        scheduledEvents: (prev.scheduledEvents || []).filter((e) => e.id !== eventId),
      }));
      if (driveUrl) deleteFromGoogleDrive(driveUrl, 'scheduledEvents', eventId).catch(() => {});
    },
    [updateDb, driveUrl]
  );

  const handleUpdateMessage = useCallback(
    (id: string, patch: Partial<Message>) => {
      setDb((prev) => {
        const nextMsgs = prev.messages.map((m) => (m.id === id ? { ...m, ...patch } : m));
        const next = { ...prev, messages: nextMsgs };
        saveDatabase(next);
        const updated = nextMsgs.find((m) => m.id === id);
        if (updated && driveUrl && patch.deliveryStatus !== 'sending') {
          const isInline = updated.imageUrl?.startsWith('data:') || updated.fileUrl?.startsWith('data:');
          if (!isInline) {
            upsertToGoogleDrive(driveUrl, 'messages', updated).catch(() => {});
          }
        }
        return next;
      });
    },
    [driveUrl]
  );

  const handleDeleteMessage = useCallback(
    (id: string) => {
      setDb((prev) => {
        const next = { ...prev, messages: prev.messages.filter((m) => m.id !== id) };
        saveDatabase(next);
        return next;
      });
      deleteFromGoogleDrive(driveUrl, 'messages', id).catch(() => {});
    },
    [driveUrl]
  );

  const handleMarkThreadRead = useCallback(
    (threadId: string) => {
      if (!currentUser) return;
      setDb((prev) => {
        let changed = false;
        const nextMsgs = prev.messages.map((m) => {
          if (matchesThreadId(m.threadId, threadId) && m.senderId !== currentUser.id && !m.read) {
            changed = true;
            const upd = { ...m, read: true, deliveryStatus: 'read' as const };
            if (driveUrl) upsertToGoogleDrive(driveUrl, 'messages', upd).catch(() => {});
            return upd;
          }
          return m;
        });
        if (!changed) return prev;
        const next = { ...prev, messages: nextMsgs };
        saveDatabase(next);
        return next;
      });
    },
    [currentUser, driveUrl]
  );

  if (!currentUser) {
    return (
      <LoginScreen
        batches={db.batches}
        users={db.users}
        driveStatus={driveStatus}
        onLogin={handleLogin}
        onRegisterUser={handleRegisterUser}
        onConnectDrive={handleConnectDrive}
      />
    );
  }

  const trainerForStudent =
    db.users.find((u) => u.id === currentBatch?.trainerId) ||
    db.users.find((u) => u.role === 'admin') ||
    currentUser;

  const isAdmin = currentUser.role === 'admin';

  return (
    <div
      className={`${darkMode ? 'nls-dark-shell bg-[#000000] text-[#F5F5F7]' : 'nls-light-shell bg-[#FFFFFF] text-[#1B1A1D]'} min-h-screen max-w-[480px] mx-auto relative`}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
    >
      <header className="safe-top sticky top-0 z-30 bg-[#000000] border-b border-[#14141A] px-4 py-2.5 flex items-center justify-between">
        <button type="button" onClick={() => setTab('home')} className="tap flex items-center gap-2" aria-label="NLS Home">
          <NLSWordmark className="h-8 w-auto" darkMode={darkMode} />
          {isAdmin && (
            <span className="text-[9.5px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#241236] border border-[#8B5CF6]/50 text-[#C4B5FD]">
              Admin
            </span>
          )}
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              haptic(8);
              toggleDarkMode();
            }}
            className="tap w-9 h-9 rounded-full bg-[#101015] border border-[#1F1F26] flex items-center justify-center"
            aria-label="Toggle Dark Mode"
            title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {darkMode ? <Sun className="w-[17px] h-[17px] text-[#FBBF24]" /> : <Moon className="w-[17px] h-[17px] text-[#1B1A1D]" />}
          </button>
          {!isAdmin && (
            <button
              type="button"
              onClick={() => {
                haptic(10);
                setAiBuddyOpen(true);
              }}
              className="tap h-9 px-2.5 rounded-full bg-[#1C1230] border border-[#8B5CF6]/55 flex items-center gap-1 text-[10.5px] font-bold text-[#E9D5FF]"
              aria-label="Ask NLS AI Buddy"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#C084FC]" />
              AI
            </button>
          )}
          {!isAdmin && (
            <button
              type="button"
              onClick={() => {
                haptic(10);
                const today = todayISO();
                const todayAtt = db.attendance.find((a) => a.studentId === currentUser.id && a.date === today);
                openCamera(todayAtt?.timeIn && !todayAtt.timeOut ? 'checkout' : 'checkin');
              }}
              className="tap w-9 h-9 rounded-full bg-[#101015] border border-[#1F1F26] flex items-center justify-center"
              aria-label="Open Live GPS Camera"
            >
              <Camera className="w-[18px] h-[18px] text-[#F5F5F7]" />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              haptic(8);
              setAlertsOpen(true);
            }}
            className="tap relative w-9 h-9 rounded-full bg-[#101015] border border-[#1F1F26] flex items-center justify-center"
            aria-label="Notifications"
          >
            <Bell className="w-[18px] h-[18px] text-[#F5F5F7]" />
            {(pendingAssignCount > 0 || !online) && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#EC4899]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              haptic(10);
              setChatThreadId(undefined);
              setChatOpen(true);
            }}
            className="tap relative w-9 h-9 rounded-full bg-[#101015] border border-[#1F1F26] flex items-center justify-center"
            aria-label="Messages"
          >
            <Send className="w-[17px] h-[17px] text-[#F5F5F7]" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#EF4444] text-[10px] font-extrabold text-white flex items-center justify-center border-2 border-black">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Instagram Pull-to-Refresh Indicator */}
      {(pullY > 4 || refreshing) && (
        <div
          className="fixed left-1/2 -translate-x-1/2 top-14 z-40 pointer-events-none flex items-center justify-center"
          style={{
            transform: `translate(-50%, ${refreshing ? 18 : Math.min(54, pullY * 0.85)}px)`,
            opacity: refreshing ? 1 : Math.min(1, pullY / 42),
            transition: pullY === 0 ? 'transform 0.2s ease, opacity 0.2s ease' : 'none',
          }}
        >
          <span className="w-10 h-10 rounded-full bg-[#121218] border border-[#2E2E3E] shadow-xl flex items-center justify-center">
            <RefreshCw
              className={`w-5 h-5 text-[#38BDF8] ${refreshing ? 'animate-spin' : ''}`}
              style={!refreshing ? { transform: `rotate(${pullY * 4}deg)` } : undefined}
            />
          </span>
        </div>
      )}

      {!online && (
        <div className="mx-4 mt-2 px-3 py-2 rounded-xl bg-[#2E2009] border border-[#F59E0B]/40 text-[#FBBF24] text-[11px] font-medium flex items-center gap-2">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          Offline Mode — saved locally until internet returns.
        </div>
      )}

      {db.settings.announcementBanner?.trim() && (
        <div className="mx-4 mt-2 px-3.5 py-2.5 rounded-2xl bg-[#1A1228] border border-[#8B5CF6]/40 text-[#E9D5FF] text-[11.5px] font-medium leading-snug">
          {db.settings.announcementBanner}
        </div>
      )}

      {!isAdmin &&
        db.settings.latestAppVersion &&
        db.settings.latestAppVersion.trim() !== '' &&
        db.settings.latestAppVersion.trim() !== CURRENT_APP_VERSION &&
        db.settings.updateUrl?.trim() && (
          <div className="mx-4 mt-2 px-3.5 py-2.5 rounded-2xl bg-[#12202E] border border-[#38BDF8]/45 flex items-center justify-between gap-2 text-[11.5px] text-[#BAE6FD]">
            <span>
              New update <strong>v{db.settings.latestAppVersion}</strong> available
            </span>
            <a
              href={db.settings.updateUrl}
              target="_blank"
              rel="noreferrer"
              className="shrink-0 px-3 py-1 rounded-full bg-[#38BDF8] text-[#05101A] font-bold text-[10.5px]"
            >
              Update
            </a>
          </div>
        )}

      {globalToast && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 pointer-events-none px-4 py-2 rounded-full bg-[#0E1E19] border border-[#10B981]/50 text-xs font-semibold text-[#6EE7B7] flex items-center gap-1.5 shadow-xl whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          {globalToast}
        </div>
      )}

      <main
        style={{
          transform: pullY > 0 ? `translateY(${Math.round(pullY * 0.35)}px)` : undefined,
          transition: pullY === 0 ? 'transform 0.2s ease' : 'none',
        }}
      >
        <Suspense fallback={<ViewSkeleton />}>
        {isAdmin ? (
          <AdminDashboard
            admin={currentUser}
            db={db}
            driveStatus={driveStatus}
            driveUrl={driveUrl}
            darkMode={darkMode}
            requestedSection={adminRequestedSection}
            onUpdateDb={updateDb}
            onDeleteAssignment={handleDeleteAssignment}
            onDeleteHoliday={handleDeleteHoliday}
            onDeleteScheduledEvent={handleDeleteScheduledEvent}
            onOpenChatWith={(tid) => {
              setChatThreadId(tid);
              setChatOpen(true);
            }}
            onSyncGoogleSheet={runSync}
            onConnectDrive={handleConnectDrive}
            onDisconnectDrive={handleDisconnectDrive}
            onLogout={handleLogout}
          />
        ) : (
          <>
            {tab === 'home' && (
              <StudentHome
                user={currentUser}
                batch={currentBatch}
                users={db.users}
                assignments={db.assignments}
                submissions={db.submissions}
                attendance={db.attendance}
                feedback={db.dailyFeedback}
                notices={db.notices}
                syllabus={db.syllabus}
                syllabusProgress={db.syllabusProgress}
                duolingoLogs={db.duolingoLogs}
                holidays={db.holidays || []}
                scheduledEvents={db.scheduledEvents || []}
                darkMode={darkMode}
                onOpenCameraCheckIn={() => openCamera('checkin')}
                onOpenCameraCheckOut={() => openCamera('checkout')}
                onOpenSubmitFor={(asgId) => {
                  setSubmitAssignmentId(asgId);
                  setTab('submit');
                }}
                onMarkReadUnderstood={handleMarkReadUnderstood}
                onOpenFeedback={() => setFeedbackOpen(true)}
                onGoAttendance={() => setTab('attendance')}
                onGoCourse={(sub) => {
                  if (sub) setCourseSubTab(sub);
                  setTab('course');
                }}
                onOpenDuolingo={() => setDuolingoOpen(true)}
                onOpenSkills={() => setSkillsOpen(true)}
                onOpenNotebook={() => setNotebookOpen(true)}
              />
            )}

            {tab === 'course' && (
              <CourseHub
                user={currentUser}
                batch={currentBatch}
                syllabus={db.syllabus}
                progress={db.syllabusProgress}
                timetable={db.timetable}
                paperPattern={db.paperPattern}
                geminiApiKey={db.settings.geminiApiKey}
                darkMode={darkMode}
                initialSubTab={courseSubTab}
                onToggleProgress={handleToggleSyllabusProgress}
              />
            )}

            {tab === 'submit' && (
              <SubmitHub
                user={currentUser}
                assignments={db.assignments}
                submissions={db.submissions}
                initialAssignmentId={submitAssignmentId}
                attachedCameraPhoto={attachedCameraPhoto}
                onClearAttachedCamera={() => setAttachedCameraPhoto(null)}
                onOpenCameraForAssignment={(id) => openCamera('assignment', id)}
                onSubmitWork={handleSubmitWork}
              />
            )}

            {tab === 'attendance' && (
              <AttendanceView
                user={currentUser}
                attendance={db.attendance}
                holidays={db.holidays || []}
                onOpenCheckIn={() => openCamera('checkin')}
                onOpenCheckOut={() => openCamera('checkout')}
                onMarkLeave={handleMarkLeave}
              />
            )}

            {tab === 'profile' && (
              <ProfileAndCV
                user={currentUser}
                batch={currentBatch}
                attendance={db.attendance}
                submissions={db.submissions}
                feedback={db.dailyFeedback}
                resources={db.resources}
                skills={db.skills}
                syllabus={db.syllabus}
                syllabusProgress={db.syllabusProgress}
                duolingoLogs={db.duolingoLogs}
                darkMode={darkMode}
                onToggleDarkMode={toggleDarkMode}
                onOpenFeedback={() => setFeedbackOpen(true)}
                onOpenCv={() => setCvOpen(true)}
                onOpenDuolingo={() => setDuolingoOpen(true)}
                onOpenSkills={() => setSkillsOpen(true)}
                onOpenNotebook={() => setNotebookOpen(true)}
                onLogout={handleLogout}
              />
            )}
          </>
        )}
        </Suspense>
      </main>

      {!isAdmin && <BottomDock activeTab={tab} darkMode={darkMode} onSelect={(t) => setTab(t)} pendingCount={pendingAssignCount} />}

      <Suspense fallback={null}>
      {!isAdmin && cameraOpen && (
        <GpsCameraOverlay
          open={cameraOpen}
          mode={cameraMode}
          dragOffset={dragOffset}
          user={currentUser}
          batch={currentBatch}
          fallbackCentre={db.settings.trainingCentreLabel}
          onClose={() => setCameraOpen(false)}
          onMarkCheckIn={handleMarkCheckIn}
          onMarkCheckOut={handleMarkCheckOut}
          onAttachToAssignment={handleAttachCameraPhoto}
        />
      )}

      {chatOpen && (
        <ChatDrawer
          open={chatOpen}
          currentUser={currentUser}
          users={db.users}
          batches={db.batches}
          messages={db.messages}
          driveUrl={driveUrl}
          initialThreadId={chatThreadId}
          backSignal={{ count: chatBackCount, handledRef: chatBackHandledRef }}
          onClose={() => setChatOpen(false)}
          onSendMessage={handleSendMessage}
          onUpdateMessage={handleUpdateMessage}
          onDeleteMessage={handleDeleteMessage}
          onMarkThreadRead={handleMarkThreadRead}
        />
      )}

      {!isAdmin && (
        <>
          {feedbackOpen && (
            <FeedbackModal
              open={feedbackOpen}
              user={currentUser}
              batch={currentBatch}
              settings={db.settings}
              feedback={db.dailyFeedback}
              onClose={() => setFeedbackOpen(false)}
              onSaveLocalFeedback={handleSaveFeedback}
              onSyncNow={runSync}
            />
          )}
          {duolingoOpen && (
            <DuolingoModal
              open={duolingoOpen}
              user={currentUser}
              logs={db.duolingoLogs}
              onClose={() => setDuolingoOpen(false)}
              onSaveLog={handleSaveDuolingoLog}
            />
          )}
          {aiBuddyOpen && (
            <AiBuddyModal
              open={aiBuddyOpen}
              geminiApiKey={db.settings.geminiApiKey}
              onClose={() => setAiBuddyOpen(false)}
            />
          )}
          {notebookOpen && (
            <NotebookModal
              open={notebookOpen}
              studentId={currentUser.id}
              notes={db.notebookNotes || []}
              darkMode={darkMode}
              geminiApiKey={db.settings.geminiApiKey}
              onSaveNote={handleSaveNotebookNote}
              onClose={() => setNotebookOpen(false)}
            />
          )}
          {skillsOpen && (
            <SkillsModal
              open={skillsOpen}
              user={currentUser}
              batch={currentBatch}
              skills={db.skills}
              notebookNotes={db.notebookNotes || []}
              darkMode={darkMode}
              onClose={() => setSkillsOpen(false)}
            />
          )}
          {cvOpen && (
            <CvModal
              open={cvOpen}
              student={currentUser}
              batch={currentBatch}
              trainerName={trainerForStudent.name}
              instituteName={db.settings.instituteName}
              attendance={db.attendance}
              skills={db.skills}
              assignments={db.assignments}
              submissions={db.submissions}
              onClose={() => setCvOpen(false)}
            />
          )}
        </>
      )}
      </Suspense>

      {alertsOpen && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-end sm:items-center justify-center p-3 nls-fade-in">
          <div className="w-full max-w-[440px] bg-[#0B0B0D] border border-[#1F1F26] rounded-3xl p-4 space-y-3 nls-slide-up">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Alerts & Updates</h3>
              <button
                type="button"
                onClick={() => setAlertsOpen(false)}
                className="tap w-9 h-9 rounded-full bg-[#16161E] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {pendingAssignCount > 0 && (
                <div className="p-3 rounded-2xl bg-[#1A1228] border border-[#8B5CF6]/40 text-[#DDD6FE]">
                  You have <strong>{pendingAssignCount}</strong> pending assignment(s) waiting for submission.
                </div>
              )}
              {unreadCount > 0 && (
                <div className="p-3 rounded-2xl bg-[#12202E] border border-[#38BDF8]/40 text-[#BAE6FD]">
                  You have <strong>{unreadCount}</strong> unread message(s) in Chat.
                </div>
              )}
              {db.notices.length === 0 ? (
                <p className="text-[#8E8E98] py-4 text-center">No notices right now.</p>
              ) : (
                db.notices.slice(0, 3).map((n) => (
                  <div key={n.id} className="p-3 rounded-2xl bg-[#121216] border border-[#1F1F26]">
                    <div className="font-bold text-[#F5F5F7]">{n.title}</div>
                    <div className="text-[#A1A1AA] mt-0.5">{n.body}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
