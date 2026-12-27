export type UserRole = 'admin' | 'student';
export type StreamType = 'ITES' | 'Logistics' | 'Other';

export type TabId = 'home' | 'course' | 'submit' | 'attendance' | 'profile';

export interface Batch {
  id: string;
  name: string;
  stream: StreamType;
  trainerId: string;
  active: boolean;
  createdAt: string;
}

export interface User {
  id: string;
  role: UserRole;
  name: string;
  rollNo: string;
  phone: string;
  pin: string;
  pinHash?: string;
  pinSalt?: string;
  batchId: string;
  area?: string;
  startDate: string;
  avatar?: string;
}

export type AssignmentType = 'link' | 'pdf' | 'image' | 'text';
export type AssignmentCompletionMode = 'submit' | 'read_understand';

export interface Assignment {
  id: string;
  batchIds: string[];
  title: string;
  description: string;
  type: AssignmentType;
  completionMode?: AssignmentCompletionMode;
  fileUrl?: string;
  dueDate: string;
  createdBy: string;
  createdAt: string;
}

export interface GpsMeta {
  lat: number;
  lng: number;
  stationName: string;
  address: string;
  capturedAt: string;
  isLiveGps: boolean;
}

export type SubmissionStatus = 'pending' | 'checked' | 'retry';

export interface Submission {
  id: string;
  assignmentId: string;
  studentId: string;
  textAnswer?: string;
  mediaUrl?: string;
  mediaName?: string;
  mediaType?: 'image' | 'pdf';
  gpsMeta?: GpsMeta;
  status: SubmissionStatus;
  scoreBoost?: number;
  skillId?: string;
  trainerNote?: string;
  trainerVoiceUrl?: string;
  understood?: boolean;
  readCompletedAt?: string;
  submittedAt: string;
}

export type AttendanceStatus = 'present' | 'absent' | 'late' | 'leave';

export interface AttendanceRecord {
  id: string;
  studentId: string;
  batchId: string;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  photoUrl?: string; // check-in live GPS photo
  gpsLocation?: string;
  stationName?: string;
  timeIn?: string;
  checkOutPhotoUrl?: string; // check-out live GPS photo
  checkOutGps?: string;
  checkOutStation?: string;
  timeOut?: string;
  hoursLogged?: number;
  reason?: string;
  lateMinutes?: number;
  earlyLeave?: boolean;
  earlyLeaveReason?: string;
  earlyLeaveParentPhone?: string;
  source?: 'live_camera' | 'ai_register_scan' | 'leave_request' | 'manual';
}

export interface SkillHistoryPoint {
  date: string;
  pct: number;
  note: string;
}

export interface SkillRecord {
  id: string;
  studentId: string;
  skillName: string;
  day1Pct: number;
  currentPct: number;
  updatedAt: string;
  history: SkillHistoryPoint[];
}

export interface Message {
  id: string;
  threadId: string;
  senderId: string;
  receiverId: string;
  batchId?: string;
  text: string;
  voiceUrl?: string;
  imageUrl?: string;
  fileUrl?: string;
  fileName?: string;
  fileSize?: number;
  fileType?: 'pdf' | 'doc' | 'image' | 'other';
  linkUrl?: string;
  replyToId?: string;
  replyText?: string;
  reactions?: Record<string, string[]>;
  deliveryStatus?: 'sending' | 'sent' | 'read' | 'failed';
  uploadPct?: number;
  read: boolean;
  timestamp: string;
}

export interface DailyFeedback {
  id: string;
  studentId: string;
  date: string;
  learned: string;
  activities?: string;
  difficulties: string;
  suggestions: string;
  rating?: string;
  likedSession?: string;
  syncedFromGoogleForm: boolean;
  pendingSync?: boolean;
  createdAt: string;
}

export interface Notice {
  id: string;
  batchIds: string[];
  title: string;
  body: string;
  createdBy: string;
  createdAt: string;
  pinned?: boolean;
}

export interface StudyResource {
  id: string;
  title: string;
  stream: StreamType | 'All';
  category: 'Interview Script' | 'PDF Guide' | 'Notes' | 'Checklist';
  sizeLabel: string;
  content: string;
  url?: string;
  savedOffline?: boolean;
}

/* ---- NEW: Syllabus, Timetable, Paper Pattern & Duolingo Tracker ---- */

export interface SubModule {
  id: string; // e.g. '1.1'
  title: string;
  summaryEn: string;
  summaryMr: string;
  example?: string;
  googleQuery?: string;
}

export interface SyllabusModule {
  id: string; // e.g. 'mod_1'
  number: number;
  title: string;
  hours: number;
  stream: StreamType;
  subModules: SubModule[];
}

export interface SyllabusProgressItem {
  studentId: string;
  subModuleId: string;
  completed: boolean;
  understood: boolean;
  updatedAt: string;
}

export interface TimetableSlot {
  id: string;
  batchId: string;
  day: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat';
  timeRange: string;
  subject: string;
  moduleTag: string;
  room: string;
  trainer: string;
}

export interface PaperPatternSection {
  id: string;
  stream: StreamType;
  part: string;
  marks: number;
  duration: string;
  questionType: string;
  topics: string;
}

export interface DuolingoLog {
  id: string;
  studentId: string;
  date: string; // YYYY-MM-DD
  minutes: number;
  xp: number;
  streakDays: number;
  lessonNote?: string;
  screenshotUrl?: string;
  createdAt: string;
}

export interface NotebookMistake {
  wrong: string;
  right: string;
  reason: string;
}

export interface NotebookAnalysis {
  mistakeCount: number;
  mistakes: NotebookMistake[];
  structuredEn: string;
  marathi: string;
  accuracyPct?: number;
  checkedAt?: string;
}

export interface NotebookNote {
  id: string;
  studentId: string;
  title: string;
  rawText: string;
  wordCount?: number;
  updatedAt: string;
  analysis?: NotebookAnalysis;
}

export interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export interface HolidayRecord {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  batchIds: string[]; // ['all'] or specific batch IDs
  createdBy: string;
  createdAt: string;
}

export interface ScheduledEvent {
  id: string;
  kind: 'assignment' | 'test' | 'event';
  title: string;
  description: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  batchIds: string[];
  createdBy: string;
  createdAt: string;
}

export interface RemoteAppConfig {
  id: string; // always 'global'
  geminiApiKeys?: string;
  googleFormUrl?: string;
  googleSheetJsonUrl?: string;
  announcementBanner?: string;
  latestAppVersion?: string;
  updateUrl?: string;
  updatedAt: string;
}

export interface AppSettings {
  googleFormUrl: string;
  googleSheetJsonUrl: string;
  geminiApiKey?: string;
  announcementBanner?: string;
  latestAppVersion?: string;
  updateUrl?: string;
  firebaseConfig?: FirebaseClientConfig;
  lastSyncAt?: string;
  lastSyncStatus?: string;
  instituteName: string;
  trainingCentreLabel: string;
}

export interface AppDatabase {
  batches: Batch[];
  users: User[];
  assignments: Assignment[];
  submissions: Submission[];
  attendance: AttendanceRecord[];
  skills: SkillRecord[];
  messages: Message[];
  dailyFeedback: DailyFeedback[];
  notices: Notice[];
  resources: StudyResource[];
  syllabus: SyllabusModule[];
  syllabusProgress: SyllabusProgressItem[];
  timetable: TimetableSlot[];
  paperPattern: PaperPatternSection[];
  duolingoLogs: DuolingoLog[];
  notebookNotes: NotebookNote[];
  holidays?: HolidayRecord[];
  scheduledEvents?: ScheduledEvent[];
  remoteConfig?: RemoteAppConfig[];
  settings: AppSettings;
}
