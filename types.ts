export type UserRole = 'STUDENT' | 'MODERATOR' | 'ADMIN';
export type UserPlan = 'FREE' | 'PREMIUM_DEMO' | 'PREMIUM';
export type SubscriptionCycle = 'MONTHLY' | 'ANNUAL';
export type ThemePreference = 'light' | 'dark';

export type WorkspaceView =
  | 'dashboard'
  | 'grades'
  | 'projects'
  | 'planning'
  | 'flashcards'
  | 'tools'
  | 'stats'
  | 'leaderboard'
  | 'history'
  | 'customization'
  | 'billing'
  | 'settings'
  | 'admin';

export type AccentPalette = 'claude' | 'slate' | 'forest' | 'burgundy' | 'navy' | 'sand';
export type UiDensity = 'compact' | 'standard' | 'relaxed';
export type CardRadius = 'sharp' | 'standard' | 'soft';
export type DashboardWidgetId =
  | 'kpis'
  | 'focusTimer'
  | 'upcomingTasks'
  | 'recentNotes'
  | 'weakSubjects'
  | 'quickCalc';

export interface FocusPresetProfile {
  id: string;
  label: string;
  workMinutes: number;
  breakMinutes: number;
}

export interface BlockedWindow {
  id: string;
  label: string;
  startHour: number;
  endHour: number;
}

export interface GradingRules {
  enabled: boolean;
  minPassingScore: number;
  eliminatoryScore: number;
  typeWeights: {
    DS: number;
    DM: number;
    TP: number;
    INTERRO: number;
    EXAM: number;
  };
}

export interface LayoutPreset {
  id: string;
  name: string;
  visibleWidgets: DashboardWidgetId[];
  widgetOrder: DashboardWidgetId[];
}

export interface ProfileCustomization {
  accentPalette: AccentPalette;
  density: UiDensity;
  cardRadius: CardRadius;
  visibleWidgets: DashboardWidgetId[];
  widgetOrder: DashboardWidgetId[];
  activeLayoutName: string;
  savedLayouts: LayoutPreset[];
  focusPresets: FocusPresetProfile[];
  dailyTargetsByWeekday: number[]; // 7 entries [Lun..Dim] in hours
  blockedWindows: BlockedWindow[];
  gradingRules: GradingRules;
}

export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH';
export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'DONE';
export type TaskType = 'HOMEWORK' | 'EXAM' | 'REVISION' | 'PROJECT';
export type AssessmentType = 'DS' | 'DM' | 'TP' | 'INTERRO' | 'EXAM';
export type DemoRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type StudySessionMode = 'POMODORO' | 'DEEP_50' | 'CUSTOM';
export type TemplateModerationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type PaymentMethod = 'CARD_CMI' | 'BANK_TRANSFER_RIB' | 'CASH_SLIP';
export type PaymentStatus = 'PENDING_VERIFICATION' | 'PAID' | 'REJECTED';

export interface Profile {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  schoolLevel: string;
  role: UserRole;
  plan: UserPlan;
  subscriptionCycle: SubscriptionCycle | null;
  demoCodeUsed: string | null;
  demoRequestId: string | null;
  demoExpiresAt: number | null;
  customization: ProfileCustomization | null;
  aiQuotaUsed: number;
  xp: number;
  streak: number;
  lastStudyDate: string | null;
  themePreference: ThemePreference;
  createdAt: number;
  updatedAt: number;
}

export interface PaymentRecord {
  id: string;
  userId: string;
  userEmail: string;
  fullName: string;
  planType: 'PREMIUM';
  billingCycle: SubscriptionCycle;
  amountMad: number;
  paymentMethod: PaymentMethod;
  orderReference: string;
  proofReference: string | null;
  status: PaymentStatus;
  receiptNumber: string | null;
  rejectionReason: string | null;
  createdAt: number;
  validatedAt: number | null;
  validatedBy: string | null;
}

export interface LeaderboardEntry {
  id: string;
  userId: string;
  displayName: string;
  xp: number;
  weeklyXp: number;
  monthlyXp: number;
  streak: number;
  updatedAt: number;
}

export interface DemoRequest {
  id: string;
  fullName: string;
  email: string;
  schoolOrLevel: string;
  objective: string | null;
  status: DemoRequestStatus;
  activationCode: string | null;
  codeExpiresAt: number | null;
  demoDurationDays: number;
  rejectionReason: string | null;
  adminNotifiedAt: number | null;
  emailSentAt: number | null;
  usedAt: number | null;
  usedByUid: string | null;
  reviewedBy: string | null;
  reviewedAt: number | null;
  createdAt: number;
}

export interface Subject {
  id: string;
  userId: string;
  name: string;
  coefficient: number;
  color: string;
  targetAverage: number;
  weeklyGoalHours: number;
  createdAt: number;
}

export interface GradeEntry {
  id: string;
  userId: string;
  subjectId: string;
  title: string;
  assessmentType: AssessmentType;
  score: number;
  maxScore: number;
  coefficient: number;
  period: string;
  date: string;
  notes: string | null;
  createdAt: number;
}

export interface StudyTask {
  id: string;
  userId: string;
  subjectId: string | null;
  title: string;
  description: string | null;
  type: TaskType;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string | null;
  estimatedMinutes: number;
  completedAt: number | null;
  createdAt: number;
}

export interface StudyNote {
  id: string;
  userId: string;
  subjectId: string | null;
  title: string;
  content: string;
  tags: string[];
  updatedAt: number;
  createdAt: number;
}

export interface FlashcardDeck {
  id: string;
  userId: string;
  subjectId: string | null;
  title: string;
  description: string | null;
  createdAt: number;
}

export interface Flashcard {
  id: string;
  userId: string;
  deckId: string;
  front: string;
  back: string;
  tag: string | null;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  nextReviewAt: number;
  createdAt: number;
}

export interface StudySession {
  id: string;
  userId: string;
  subjectId: string | null;
  chapterLabel: string | null;
  durationMinutes: number;
  mode: StudySessionMode;
  startedAt: number;
  endedAt: number;
  xpEarned: number;
  createdAt: number;
}

export interface ActivityLog {
  id: string;
  userId: string;
  category: string;
  action: string;
  entityType: string;
  entityId: string | null;
  details: string;
  createdAt: number;
}

export interface BackupRecord {
  id: string;
  userId: string;
  label: string;
  counts: {
    subjects: number;
    grades: number;
    tasks: number;
    notes: number;
    decks: number;
    flashcards: number;
    sessions: number;
  };
  snapshot: {
    version: number;
    exportedAt: number;
    subjects: Array<Omit<Subject, 'userId'>>;
    grades: Array<Omit<GradeEntry, 'userId'>>;
    tasks: Array<Omit<StudyTask, 'userId'>>;
    studyNotes: Array<Omit<StudyNote, 'userId'>>;
    flashcardDecks: Array<Omit<FlashcardDeck, 'userId'>>;
    flashcards: Array<Omit<Flashcard, 'userId'>>;
    studySessions: Array<Omit<StudySession, 'userId'>>;
  };
  createdAt: number;
}

export interface StudyTemplate {
  id: string;
  authorId: string;
  authorName: string;
  title: string;
  category: string;
  description: string;
  isPublic: boolean;
  moderationStatus: TemplateModerationStatus;
  subjectPreset: {
    name: string;
    color: string;
    weeklyGoalHours: number;
    coefficient?: number;
    targetAverage?: number;
  };
  tasksPreset: Array<{
    title: string;
    type?: TaskType;
    priority: TaskPriority;
    estimatedMinutes: number;
    description?: string;
  }>;
  createdAt: number;
}

export interface ScheduleBlock {
  id: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  durationMinutes: number;
  title: string;
  subjectId: string | null;
  subjectName: string;
  taskType: TaskType;
  priority: TaskPriority;
  source: 'ALGO' | 'AI';
  rationale: string;
  linkedTaskId?: string | null;
}

export interface GeneratedScheduleResult {
  source: 'ALGO' | 'AI';
  summary: string;
  totalMinutes: number;
  blocks: ScheduleBlock[];
}

export type AmbientSoundKind = 'none' | 'rain' | 'whitenoise' | 'cafe' | 'wind' | 'neutral_40hz';

export type RepeatMode = 'off' | 'all' | 'one';

export interface StudyPlaylist {
  id: string;
  name: string;
  createdAt: number;
}

export interface LocalAudioTrack {
  id: string;
  title: string;
  artist: string;
  durationSec: number;
  playlistId: string;
  favorite: boolean;
  addedAt: number;
  mimeType: string;
  sizeBytes: number;
}

export type ChapterStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'TO_REVIEW' | 'MASTERED';

export interface SubjectChapter {
  id: string;
  title: string;
  status: ChapterStatus;
  progressPct: number;
  recommendedMinutes: number;
  actualMinutes: number;
}

export interface TaskSubtask {
  id: string;
  text: string;
  done: boolean;
}

export type TaskRecurrence = 'NONE' | 'DAILY' | 'WEEKLY';
export type TaskEnergyLevel = 'QUICK' | 'DEEP';

export interface FormulaItem {
  id: string;
  subjectName: string;
  chapter: string;
  title: string;
  expression: string;
  proofOrNote: string;
  knownByHeart: boolean;
  createdAt: number;
}

export interface VocabEntry {
  id: string;
  language: string;
  theme: string;
  word: string;
  translation: string;
  example: string;
  difficult: boolean;
  createdAt: number;
}

export interface ReadingEntry {
  id: string;
  title: string;
  author: string;
  totalPages: number;
  currentPage: number;
  quotes: string;
  summary: string;
  finished: boolean;
  updatedAt: number;
}

export interface ExamPrepItem {
  id: string;
  title: string;
  subjectName: string;
  examDate: string; // YYYY-MM-DD
  targetScore: number;
  mockScore: number | null;
  chapters: Array<{ id: string; text: string; done: boolean }>;
  bagChecklist: Array<{ id: string; text: string; done: boolean }>;
  postExamReview: string;
  archived: boolean;
}

export interface RoutineItem {
  id: string;
  period: 'MORNING' | 'AFTERNOON' | 'EVENING';
  label: string;
  done: boolean;
}

export interface ExtendedUiPrefs {
  textScale: 'sm' | 'md' | 'lg';
  essentialMode: boolean;
  weekStartsOn: 'monday' | 'sunday';
  timeFormat: '24h' | '12h';
  hideEmptySections: boolean;
  focusSoundChime: boolean;
  longBreakMinutes: number;
  hydrationBreakMinutes: number;
  eveningCutoffHour: number;
  anonymousLeaderboard: boolean;
}

export interface WorkspaceExtensionsData {
  version: number;
  archivedSubjectIds: string[];
  subjectOrder: string[];
  subjectChapters: Record<string, SubjectChapter[]>;
  subjectNotes: Record<string, string>;
  exemptGradeIds: string[];
  gradeTags: Record<string, 'ORAL' | 'MOCK_EXAM' | ''>;
  periodTargets: Record<string, number>;
  taskSubtasks: Record<string, TaskSubtask[]>;
  taskRecurrence: Record<string, TaskRecurrence>;
  taskEnergy: Record<string, TaskEnergyLevel>;
  taskChapterMap: Record<string, string>;
  pinnedNoteIds: string[];
  reviewedTodayNotes: Record<string, string>;
  scratchpadText: string;
  sessionJournalNotes: Record<string, string>;
  formulas: FormulaItem[];
  commonErrorsChecklist: Array<{ id: string; subject: string; text: string; fixed: boolean }>;
  vocabItems: VocabEntry[];
  readingItems: ReadingEntry[];
  examPreps: ExamPrepItem[];
  dailyRoutine: RoutineItem[];
  dayCheckIn: {
    date: string;
    energy: 'LOW' | 'MEDIUM' | 'HIGH';
    victories: string;
    leaveAside: string;
  };
  exerciseStats: {
    count: number;
    totalSeconds: number;
  };
  uiPrefs: ExtendedUiPrefs;
}

