import { useCallback, useEffect, useState } from 'react';
import {
  ExtendedUiPrefs,
  RoutineItem,
  WorkspaceExtensionsData,
} from '../types';

const EXT_STORAGE_PREFIX = 'evo_study_ext_v1_';
const EXT_SYNC_EVENT = 'evo-study-ext-updated';

export const DEFAULT_UI_PREFS: ExtendedUiPrefs = {
  textScale: 'md',
  essentialMode: false,
  weekStartsOn: 'monday',
  timeFormat: '24h',
  hideEmptySections: false,
  focusSoundChime: true,
  longBreakMinutes: 15,
  hydrationBreakMinutes: 50,
  eveningCutoffHour: 22,
  anonymousLeaderboard: false,
};

const DEFAULT_ROUTINE: RoutineItem[] = [
  { id: 'rt-1', period: 'MORNING', label: 'Préparer les 3 priorités du jour', done: false },
  { id: 'rt-2', period: 'MORNING', label: 'Relire les flashcards dues (10 min)', done: false },
  { id: 'rt-3', period: 'AFTERNOON', label: 'Session Focus sans téléphone (50 min)', done: false },
  { id: 'rt-4', period: 'AFTERNOON', label: 'Pause hydratation & repos visuel (5 min)', done: false },
  { id: 'rt-5', period: 'EVENING', label: 'Ranger le bureau et noter les acquis', done: false },
];

export function createDefaultExtensionsData(): WorkspaceExtensionsData {
  const today = new Date().toISOString().slice(0, 10);
  return {
    version: 1,
    archivedSubjectIds: [],
    subjectOrder: [],
    subjectChapters: {},
    subjectNotes: {},
    exemptGradeIds: [],
    gradeTags: {},
    periodTargets: {},
    archivedPeriods: [],
    taskSubtasks: {},
    taskRecurrence: {},
    taskEnergy: {},
    taskChapterMap: {},
    pinnedNoteIds: [],
    reviewedTodayNotes: {},
    noteCondensedVersions: {},
    scratchpadText: '',
    sessionJournalNotes: {},
    formulas: [],
    commonErrorsChecklist: [],
    vocabItems: [],
    readingItems: [],
    examPreps: [],
    dailyRoutine: DEFAULT_ROUTINE,
    dayCheckIn: {
      date: today,
      energy: 'MEDIUM',
      victories: '',
      leaveAside: '',
    },
    exerciseStats: {
      count: 0,
      totalSeconds: 0,
    },
    favoriteFeatureIds: ['f-05', 'f-11', 'f-19', 'f-37', 'f-45', 'f-69'],
    recentFeatureIds: [],
    activeStudyMethod: 'pomodoro_25_5',
    spacedReviews: [],
    weeklyTemplateSlots: [],
    mockExamsLog: [],
    chapterSessionPlans: [],
    intensiveWeeks: [],
    uiPrefs: { ...DEFAULT_UI_PREFS },
  };
}

function mergeExtensions(raw: Partial<WorkspaceExtensionsData> | null | undefined): WorkspaceExtensionsData {
  const base = createDefaultExtensionsData();
  if (!raw || typeof raw !== 'object') return base;
  return {
    ...base,
    ...raw,
    version: 1,
    archivedSubjectIds: Array.isArray(raw.archivedSubjectIds) ? raw.archivedSubjectIds : base.archivedSubjectIds,
    subjectOrder: Array.isArray(raw.subjectOrder) ? raw.subjectOrder : base.subjectOrder,
    subjectChapters: raw.subjectChapters && typeof raw.subjectChapters === 'object' ? raw.subjectChapters : {},
    subjectNotes: raw.subjectNotes && typeof raw.subjectNotes === 'object' ? raw.subjectNotes : {},
    exemptGradeIds: Array.isArray(raw.exemptGradeIds) ? raw.exemptGradeIds : [],
    gradeTags: raw.gradeTags && typeof raw.gradeTags === 'object' ? raw.gradeTags : {},
    periodTargets: raw.periodTargets && typeof raw.periodTargets === 'object' ? raw.periodTargets : {},
    archivedPeriods: Array.isArray(raw.archivedPeriods) ? raw.archivedPeriods : [],
    taskSubtasks: raw.taskSubtasks && typeof raw.taskSubtasks === 'object' ? raw.taskSubtasks : {},
    taskRecurrence: raw.taskRecurrence && typeof raw.taskRecurrence === 'object' ? raw.taskRecurrence : {},
    taskEnergy: raw.taskEnergy && typeof raw.taskEnergy === 'object' ? raw.taskEnergy : {},
    taskChapterMap: raw.taskChapterMap && typeof raw.taskChapterMap === 'object' ? raw.taskChapterMap : {},
    pinnedNoteIds: Array.isArray(raw.pinnedNoteIds) ? raw.pinnedNoteIds : [],
    reviewedTodayNotes:
      raw.reviewedTodayNotes && typeof raw.reviewedTodayNotes === 'object' ? raw.reviewedTodayNotes : {},
    noteCondensedVersions:
      raw.noteCondensedVersions && typeof raw.noteCondensedVersions === 'object' ? raw.noteCondensedVersions : {},
    scratchpadText: typeof raw.scratchpadText === 'string' ? raw.scratchpadText : '',
    sessionJournalNotes:
      raw.sessionJournalNotes && typeof raw.sessionJournalNotes === 'object' ? raw.sessionJournalNotes : {},
    formulas: Array.isArray(raw.formulas) ? raw.formulas : [],
    commonErrorsChecklist: Array.isArray(raw.commonErrorsChecklist) ? raw.commonErrorsChecklist : [],
    vocabItems: Array.isArray(raw.vocabItems) ? raw.vocabItems : [],
    readingItems: Array.isArray(raw.readingItems) ? raw.readingItems : [],
    examPreps: Array.isArray(raw.examPreps) ? raw.examPreps : [],
    dailyRoutine: Array.isArray(raw.dailyRoutine) && raw.dailyRoutine.length > 0 ? raw.dailyRoutine : base.dailyRoutine,
    dayCheckIn:
      raw.dayCheckIn && typeof raw.dayCheckIn === 'object'
        ? { ...base.dayCheckIn, ...raw.dayCheckIn }
        : base.dayCheckIn,
    exerciseStats:
      raw.exerciseStats && typeof raw.exerciseStats === 'object'
        ? {
            count: Number(raw.exerciseStats.count || 0),
            totalSeconds: Number(raw.exerciseStats.totalSeconds || 0),
          }
        : base.exerciseStats,
    favoriteFeatureIds: Array.isArray(raw.favoriteFeatureIds) ? raw.favoriteFeatureIds : base.favoriteFeatureIds,
    recentFeatureIds: Array.isArray(raw.recentFeatureIds) ? raw.recentFeatureIds : [],
    activeStudyMethod:
      raw.activeStudyMethod === 'method_52_17' ||
      raw.activeStudyMethod === 'deep_90_15' ||
      raw.activeStudyMethod === 'leitner_srs'
        ? raw.activeStudyMethod
        : 'pomodoro_25_5',
    spacedReviews: Array.isArray(raw.spacedReviews) ? raw.spacedReviews : [],
    weeklyTemplateSlots: Array.isArray(raw.weeklyTemplateSlots) ? raw.weeklyTemplateSlots : [],
    mockExamsLog: Array.isArray(raw.mockExamsLog) ? raw.mockExamsLog : [],
    chapterSessionPlans: Array.isArray(raw.chapterSessionPlans) ? raw.chapterSessionPlans : [],
    intensiveWeeks: Array.isArray(raw.intensiveWeeks) ? raw.intensiveWeeks : [],
    uiPrefs: {
      ...DEFAULT_UI_PREFS,
      ...(raw.uiPrefs && typeof raw.uiPrefs === 'object' ? raw.uiPrefs : {}),
    },
  };
}

export function loadWorkspaceExtensions(userId: string): WorkspaceExtensionsData {
  if (!userId) return createDefaultExtensionsData();
  try {
    const raw = localStorage.getItem(`${EXT_STORAGE_PREFIX}${userId}`);
    if (!raw) return createDefaultExtensionsData();
    return mergeExtensions(JSON.parse(raw));
  } catch {
    return createDefaultExtensionsData();
  }
}

export function saveWorkspaceExtensions(userId: string, data: WorkspaceExtensionsData): void {
  if (!userId) return;
  try {
    localStorage.setItem(`${EXT_STORAGE_PREFIX}${userId}`, JSON.stringify(data));
    window.dispatchEvent(new CustomEvent(EXT_SYNC_EVENT, { detail: { userId } }));
  } catch {
    // Ignore storage quota errors
  }
}

export function useWorkspaceExtensions(userId: string) {
  const [ext, setExt] = useState<WorkspaceExtensionsData>(() => loadWorkspaceExtensions(userId));

  useEffect(() => {
    setExt(loadWorkspaceExtensions(userId));
  }, [userId]);

  useEffect(() => {
    const handleSync = (event: Event) => {
      const detail = (event as CustomEvent)?.detail;
      if (!detail || detail.userId === userId) {
        setExt(loadWorkspaceExtensions(userId));
      }
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === `${EXT_STORAGE_PREFIX}${userId}`) {
        setExt(loadWorkspaceExtensions(userId));
      }
    };
    window.addEventListener(EXT_SYNC_EVENT, handleSync);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(EXT_SYNC_EVENT, handleSync);
      window.removeEventListener('storage', handleStorage);
    };
  }, [userId]);

  const updateExt = useCallback(
    (updater: (prev: WorkspaceExtensionsData) => WorkspaceExtensionsData) => {
      const latest = loadWorkspaceExtensions(userId);
      const next = mergeExtensions(updater(latest));
      saveWorkspaceExtensions(userId, next);
      setExt(next);
      return next;
    },
    [userId]
  );

  const importExtensions = useCallback(
    (incoming: Partial<WorkspaceExtensionsData>, mode: 'merge' | 'replace') => {
      if (mode === 'replace') {
        const next = mergeExtensions(incoming);
        saveWorkspaceExtensions(userId, next);
        setExt(next);
        return;
      }
      updateExt((prev) => ({
        ...prev,
        archivedSubjectIds: Array.from(
          new Set([...prev.archivedSubjectIds, ...(incoming.archivedSubjectIds || [])])
        ),
        subjectChapters: { ...prev.subjectChapters, ...(incoming.subjectChapters || {}) },
        subjectNotes: { ...prev.subjectNotes, ...(incoming.subjectNotes || {}) },
        exemptGradeIds: Array.from(new Set([...prev.exemptGradeIds, ...(incoming.exemptGradeIds || [])])),
        gradeTags: { ...prev.gradeTags, ...(incoming.gradeTags || {}) },
        periodTargets: { ...prev.periodTargets, ...(incoming.periodTargets || {}) },
        taskSubtasks: { ...prev.taskSubtasks, ...(incoming.taskSubtasks || {}) },
        taskRecurrence: { ...prev.taskRecurrence, ...(incoming.taskRecurrence || {}) },
        taskEnergy: { ...prev.taskEnergy, ...(incoming.taskEnergy || {}) },
        pinnedNoteIds: Array.from(new Set([...prev.pinnedNoteIds, ...(incoming.pinnedNoteIds || [])])),
        formulas: [...prev.formulas, ...(incoming.formulas || [])].slice(0, 300),
        vocabItems: [...prev.vocabItems, ...(incoming.vocabItems || [])].slice(0, 500),
        readingItems: [...prev.readingItems, ...(incoming.readingItems || [])].slice(0, 150),
        examPreps: [...prev.examPreps, ...(incoming.examPreps || [])].slice(0, 100),
        archivedPeriods: Array.from(new Set([...prev.archivedPeriods, ...(incoming.archivedPeriods || [])])),
        noteCondensedVersions: { ...prev.noteCondensedVersions, ...(incoming.noteCondensedVersions || {}) },
        favoriteFeatureIds: Array.from(
          new Set([...prev.favoriteFeatureIds, ...(incoming.favoriteFeatureIds || [])])
        ),
        spacedReviews: [...prev.spacedReviews, ...(incoming.spacedReviews || [])].slice(0, 150),
        weeklyTemplateSlots: [...prev.weeklyTemplateSlots, ...(incoming.weeklyTemplateSlots || [])].slice(0, 100),
        mockExamsLog: [...prev.mockExamsLog, ...(incoming.mockExamsLog || [])].slice(0, 150),
        chapterSessionPlans: [...prev.chapterSessionPlans, ...(incoming.chapterSessionPlans || [])].slice(0, 200),
        intensiveWeeks: [...prev.intensiveWeeks, ...(incoming.intensiveWeeks || [])].slice(0, 30),
        uiPrefs: { ...prev.uiPrefs, ...(incoming.uiPrefs || {}) },
      }));
    },
    [userId, updateExt]
  );

  return { ext, updateExt, importExtensions };
}
