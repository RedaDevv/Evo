export type UserRole = 'STUDENT' | 'MODERATOR' | 'ADMIN';
export type UserPlan = 'FREE' | 'PREMIUM_DEMO' | 'PREMIUM';
export type ThemePreference = 'light' | 'dark';

export type WorkspaceView =
  | 'dashboard'
  | 'projects'
  | 'flashcards'
  | 'stats'
  | 'leaderboard'
  | 'history'
  | 'settings';

export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH';
export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'DONE';
export type DemoRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type StudySessionMode = 'POMODORO' | 'DEEP_50' | 'CUSTOM';
export type TemplateModerationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface Profile {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  role: UserRole;
  plan: UserPlan;
  demoCodeUsed: string | null;
  demoRequestId: string | null;
  demoExpiresAt: number | null;
  xp: number;
  streak: number;
  lastStudyDate: string | null;
  themePreference: ThemePreference;
  createdAt: number;
  updatedAt: number;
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
  rejectionReason: string | null;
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
  color: string;
  weeklyGoalHours: number;
  createdAt: number;
}

export interface StudyTask {
  id: string;
  userId: string;
  subjectId: string | null;
  title: string;
  description: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string | null;
  estimatedMinutes: number;
  completedAt: number | null;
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
    tasks: number;
    decks: number;
    flashcards: number;
    sessions: number;
  };
  snapshot: {
    version: number;
    exportedAt: number;
    subjects: Array<Omit<Subject, 'userId'>>;
    tasks: Array<Omit<StudyTask, 'userId'>>;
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
  };
  tasksPreset: Array<{
    title: string;
    priority: TaskPriority;
    estimatedMinutes: number;
    description?: string;
  }>;
  createdAt: number;
}

export type AmbientSoundKind = 'none' | 'rain' | 'whitenoise' | 'neutral_40hz';

// Legacy aliases kept for spotify.js or small helpers if needed
export interface User {
  id: string;
  email: string;
  name: string;
}
