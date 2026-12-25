import { AppDatabase, SkillRecord, StreamType } from '../types';
import { todayISO } from './utils';
import {
  DEFAULT_LOGISTICS_SYLLABUS,
  DEFAULT_PAPER_PATTERN,
  DEFAULT_TIMETABLE,
  ITES_SYLLABUS,
} from './syllabusData';

export function defaultSkillsForStream(studentId: string, stream: StreamType, startDate: string): SkillRecord[] {
  const list =
    stream === 'Logistics'
      ? [
          'Warehouse Ops',
          'Inventory Tracking',
          'Safety Protocols',
          'Supply Chain Basics',
          'Communication',
        ]
      : [
          'Spoken English',
          'Typing Speed',
          'MS Office / MS-CIT',
          'Call Handling',
          'Email Etiquette',
        ];

  return list.map((skillName, i) => ({
    id: `sk_${studentId}_${i}`,
    studentId,
    skillName,
    day1Pct: 20,
    currentPct: 20,
    updatedAt: startDate,
    history: [{ date: startDate, pct: 20, note: 'Day 1 Baseline Assessment' }],
  }));
}

/**
 * Clean production initial database.
 * Zero fake students, zero fake messages, zero fake attendance or demo rows.
 * Only ships official batches, the real 10-Module ITeS/BPO Syllabus (200h),
 * Timetable, Paper Pattern, and helpful offline study pocket cards.
 */
export function createSeedDatabase(): AppDatabase {
  const today = todayISO();

  return {
    batches: [
      { id: 'b_ites_1', name: 'ITES Batch 1', stream: 'ITES', trainerId: '', active: true, createdAt: today },
      { id: 'b_ites_2', name: 'ITES Batch 2', stream: 'ITES', trainerId: '', active: true, createdAt: today },
      { id: 'b_log_1', name: 'Logistics Batch 1', stream: 'Logistics', trainerId: '', active: true, createdAt: today },
      { id: 'b_log_2', name: 'Logistics Batch 2', stream: 'Logistics', trainerId: '', active: true, createdAt: today },
    ],
    users: [],
    assignments: [],
    submissions: [],
    attendance: [],
    skills: [],
    messages: [],
    dailyFeedback: [],
    notices: [],
    resources: [
      {
        id: 'res_1',
        title: 'Self-Introduction Script (60 Seconds)',
        stream: 'ITES',
        category: 'Interview Script',
        sizeLabel: 'Offline Ready',
        savedOffline: true,
        content:
          '1. Good morning Sir/Ma’am. Thank you for giving me this opportunity.\n2. My name is [Your Name]. I stay at [Area].\n3. I completed vocational ITES/BPO training at Navjeevan Lokvikas Sanstha (NLS).\n4. I know MS Office, email writing, typing (25+ WPM), CRM basics, and polite customer call handling.\n5. My strength is quick learning and punctuality.\n6. I am ready to work hard and grow with your company. Thank you!',
      },
      {
        id: 'res_2',
        title: 'Top 10 BPO Call Handling Phrases',
        stream: 'ITES',
        category: 'Notes',
        sizeLabel: 'Offline Ready',
        savedOffline: true,
        content:
          '• "Thank you for calling. How may I assist you today?"\n• "May I put your call on hold for 1 minute while I check?"\n• "Thank you for waiting patiently."\n• "I understand your concern, let me help fix this right away."\n• "Could you please confirm your registered mobile number?"\n• "Is there anything else I can assist you with today?"',
      },
      {
        id: 'res_3',
        title: 'Warehouse Safety & PPE Pocket Card',
        stream: 'Logistics',
        category: 'Checklist',
        sizeLabel: 'Offline Ready',
        savedOffline: true,
        content:
          '1. Always wear safety shoes & high-visibility vest inside bay.\n2. Bend your knees, keep back straight when lifting heavy boxes.\n3. Follow FIFO: oldest expiry / stock goes out first.\n4. Keep fire exits and yellow walkways clear at all times.\n5. Report any spill or damaged pallet to supervisor immediately.',
      },
      {
        id: 'res_4',
        title: 'Logistics Interview Q&A Cheat Sheet',
        stream: 'Logistics',
        category: 'Interview Script',
        sizeLabel: 'Offline Ready',
        savedOffline: true,
        content:
          'Q: What is FIFO?\nA: First-In, First-Out. Oldest goods are dispatched first to avoid expiry or damage.\n\nQ: What is GRN?\nA: Goods Receipt Note — proof that incoming supplier stock matches the purchase order.\n\nQ: What is SKU?\nA: Stock Keeping Unit — unique code for every product variant in the warehouse.',
      },
    ],
    syllabus: [...ITES_SYLLABUS, ...DEFAULT_LOGISTICS_SYLLABUS],
    syllabusProgress: [],
    timetable: DEFAULT_TIMETABLE,
    paperPattern: DEFAULT_PAPER_PATTERN,
    duolingoLogs: [],
    notebookNotes: [],
    holidays: [],
    scheduledEvents: [],
    settings: {
      googleFormUrl:
        (import.meta as any).env?.VITE_FEEDBACK_FORM_URL ||
        'https://docs.google.com/forms/d/e/1FAIpQLSfPRnGDFjXjY0GY7aR7ZP1W_S6zxg2jcK2QCvOnAdeA4Z9ffA/viewform',
      googleSheetJsonUrl:
        (import.meta as any).env?.VITE_FEEDBACK_SYNC_URL ||
        'https://script.google.com/macros/s/AKfycbylhDy-B6Wv9vCebiFeAh913zW-juuJLffD5EU0gGb9EbwYB-avrjm2Tv_kqTXOAjQPPw/exec',
      geminiApiKey: '',
      lastSyncStatus: 'Connected to Daily Student Session Feedback Form.',
      instituteName: 'Navjeevan Lokvikas Sanstha (NLS)',
      trainingCentreLabel: 'Near Vasind Railway Station, Thane, Maharashtra',
    },
  };
}
