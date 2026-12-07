import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  CheckCircle2,
  Volume2,
  Plus,
  ArrowRight,
  FileText,
  CalendarClock,
  StickyNote,
  Trash2,
  Undo2,
  Sparkles,
  Compass,
} from 'lucide-react';
import {
  AmbientSoundKind,
  Flashcard,
  GradeEntry,
  LeaderboardEntry,
  Profile,
  StudyNote,
  StudySession,
  StudySessionMode,
  StudyTask,
  Subject,
  ThemePreference,
  WorkspaceView,
} from '../types';
import { dbService } from '../services/database';
import { focusAudioEngine } from '../services/audioEngine';
import { isPremiumActive, mergeCustomization } from '../services/planFeatures';
import { useWorkspaceExtensions } from '../services/workspaceExtensions';
import { getFeatureById } from '../services/featuresCatalog';
import { PremiumBadge } from './PremiumGate';
import { SpotifyFocusBlock } from './Focus/SpotifyFocusBlock';
import { MusicPlayerPanel } from './Focus/MusicPlayerPanel';
import { useMusicPlayer } from './Focus/MusicPlayerContext';

interface DashboardViewProps {
  profile: Profile;
  theme?: ThemePreference;
  subjects: Subject[];
  grades: GradeEntry[];
  tasks: StudyTask[];
  notes: StudyNote[];
  flashcards: Flashcard[];
  sessions: StudySession[];
  leaderboard: LeaderboardEntry[];
  externalStartTrigger: number;
  onNavigate: (view: WorkspaceView) => void;
  onOpenNewGrade: () => void;
  onOpenNewTask: () => void;
  onOpenNewNote: () => void;
  onOpenFeature?: (featureId: string) => void;
}

type LocalTimerMode = StudySessionMode | 'DEEP_90' | 'STOPWATCH';
type TaskQuickFilter = 'ALL' | 'QUICK_15' | 'DEEP_30' | 'TODAY_PRIORITY';

function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

function formatTimerClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function computeDueLabel(dueDate: string | null): { text: string; urgent: boolean } | null {
  if (!dueDate) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${dueDate}T00:00:00`);
  const diffDays = Math.round((target.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
  if (diffDays < 0) return { text: `En retard (${Math.abs(diffDays)} j)`, urgent: true };
  if (diffDays === 0) return { text: 'Aujourd’hui', urgent: true };
  if (diffDays === 1) return { text: 'Demain', urgent: true };
  if (diffDays <= 7) return { text: `Dans ${diffDays} j`, urgent: true };
  return { text: dueDate, urgent: false };
}

const TASK_TYPE_LABELS: Record<StudyTask['type'], string> = {
  HOMEWORK: 'Devoir',
  EXAM: 'Examen / DS',
  REVISION: 'Révision',
  PROJECT: 'Projet',
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  profile,
  theme = 'light',
  subjects,
  grades,
  tasks,
  notes,
  flashcards,
  sessions,
  leaderboard,
  externalStartTrigger,
  onNavigate,
  onOpenNewGrade,
  onOpenNewTask,
  onOpenNewNote,
  onOpenFeature,
}) => {
  const hasPremium = isPremiumActive(profile);
  const custom = useMemo(() => mergeCustomization(profile.customization), [profile.customization]);
  const { ext, updateExt } = useWorkspaceExtensions(profile.userId);

  // Autonomous Focus Timer + Stopwatch State
  const [presetMode, setPresetMode] = useState<LocalTimerMode>('POMODORO');
  const [selectedPresetIdx, setSelectedPresetIdx] = useState<number>(0);
  const [customMinutes, setCustomMinutes] = useState(40);
  const [phase, setPhase] = useState<'work' | 'break'>('work');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [chapterLabel, setChapterLabel] = useState<string>('');
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [stopwatchSeconds, setStopwatchSeconds] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const sessionStartRef = useRef<number | null>(null);
  const [timerFeedback, setTimerFeedback] = useState<string | null>(null);
  const [completedCycles, setCompletedCycles] = useState(0);
  const [autoCycle, setAutoCycle] = useState(false);
  const [showSessionsJournal, setShowSessionsJournal] = useState(false);

  // Quick Filters & Undo Toast for Tasks + Scratchpad Feedback
  const [taskFilter, setTaskFilter] = useState<TaskQuickFilter>('ALL');
  const [undoToast, setUndoToast] = useState<{ task: StudyTask; prevStatus: StudyTask['status'] } | null>(null);
  const [scratchFeedback, setScratchFeedback] = useState<string | null>(null);

  const musicPlayer = useMusicPlayer();

  // Built-in Web Audio Ambient Sound State
  const [ambientKind, setAmbientKind] = useState<AmbientSoundKind>('none');
  const [volume, setVolume] = useState(0.45);

  const activeFocusPreset = hasPremium ? custom.focusPresets[selectedPresetIdx] : null;
  const workMinutes =
    presetMode === 'CUSTOM'
      ? Math.max(5, Math.min(180, customMinutes))
      : presetMode === 'DEEP_90'
      ? 90
      : presetMode === 'STOPWATCH'
      ? 25
      : activeFocusPreset
      ? activeFocusPreset.workMinutes
      : presetMode === 'POMODORO'
      ? 25
      : 50;
  const isLongBreakCycle = (completedCycles + 1) % 4 === 0;
  const baseBreakMinutes =
    presetMode === 'CUSTOM' || presetMode === 'STOPWATCH'
      ? 5
      : presetMode === 'DEEP_90'
      ? 15
      : activeFocusPreset
      ? activeFocusPreset.breakMinutes
      : presetMode === 'POMODORO'
      ? 5
      : 10;
  const breakMinutes = isLongBreakCycle
    ? Math.max(baseBreakMinutes, ext.uiPrefs.longBreakMinutes || 15)
    : baseBreakMinutes;

  useEffect(() => {
    if (externalStartTrigger > 0) {
      if (!sessionStartRef.current) sessionStartRef.current = Date.now();
      setIsRunning(true);
    }
  }, [externalStartTrigger]);

  useEffect(() => {
    return () => {
      focusAudioEngine.stop();
    };
  }, []);

  const handleModeChange = (mode: LocalTimerMode) => {
    setIsRunning(false);
    sessionStartRef.current = null;
    setPresetMode(mode);
    setPhase('work');
    setStopwatchSeconds(0);
    if (mode !== 'STOPWATCH') {
      const mins =
        mode === 'POMODORO' ? 25 : mode === 'DEEP_50' ? 50 : mode === 'DEEP_90' ? 90 : customMinutes;
      setSecondsLeft(mins * 60);
    }
  };

  const handleCustomMinutesChange = (val: number) => {
    const clamped = Math.max(5, Math.min(180, val || 25));
    setCustomMinutes(clamped);
    if (presetMode === 'CUSTOM' && !isRunning && phase === 'work') {
      setSecondsLeft(clamped * 60);
    }
  };

  const handleSelectCustomPreset = (idx: number) => {
    const preset = custom.focusPresets[idx];
    if (!preset) return;
    setIsRunning(false);
    sessionStartRef.current = null;
    setStopwatchSeconds(0);
    setSelectedPresetIdx(idx);
    setPresetMode(idx === 1 ? 'DEEP_50' : 'POMODORO');
    setPhase('work');
    setSecondsLeft(preset.workMinutes * 60);
  };

  const completeWorkSession = async (elapsedMinutes: number) => {
    const duration = Math.max(1, Math.min(600, Math.round(elapsedMinutes)));
    const startedAt = sessionStartRef.current || Date.now() - duration * 60 * 1000;
    const endedAt = Date.now();
    sessionStartRef.current = null;
    musicPlayer.handleFocusWorkCompleted();
    if (ext.uiPrefs.focusSoundChime) {
      focusAudioEngine.playChime();
    }
    setCompletedCycles((c) => c + 1);
    const firestoreMode: StudySessionMode =
      presetMode === 'STOPWATCH' || presetMode === 'DEEP_90' ? 'CUSTOM' : presetMode;
    try {
      const xp = await dbService.recordStudySession(profile, {
        subjectId: selectedSubjectId || null,
        chapterLabel: hasPremium && chapterLabel.trim() ? chapterLabel.trim() : null,
        durationMinutes: duration,
        mode: firestoreMode,
        startedAt,
        endedAt,
      });
      setTimerFeedback(`Session enregistrée (${duration} min · +${xp} XP).`);
      setChapterLabel('');
      setTimeout(() => setTimerFeedback(null), 5000);
    } catch (err: any) {
      setTimerFeedback(err?.message || 'Erreur lors de la sauvegarde de la session.');
    }
  };

  useEffect(() => {
    if (!isRunning) return;
    const id = window.setInterval(() => {
      if (presetMode === 'STOPWATCH') {
        setStopwatchSeconds((prev) => Math.min(36000, prev + 1));
        return;
      }
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRunning, presetMode]);

  useEffect(() => {
    if (!isRunning || presetMode === 'STOPWATCH' || secondsLeft > 0) return;
    if (phase === 'work') {
      completeWorkSession(workMinutes);
      setPhase('break');
      setSecondsLeft(breakMinutes * 60);
    } else {
      if (ext.uiPrefs.focusSoundChime) {
        focusAudioEngine.playChime();
      }
      if (autoCycle) {
        sessionStartRef.current = Date.now();
      } else {
        setIsRunning(false);
      }
      setPhase('work');
      setSecondsLeft(workMinutes * 60);
    }
  }, [isRunning, presetMode, secondsLeft, phase, workMinutes, breakMinutes, autoCycle, ext.uiPrefs.focusSoundChime]);

  const handleToggleRun = () => {
    if (!isRunning) {
      if (!sessionStartRef.current && (phase === 'work' || presetMode === 'STOPWATCH')) {
        sessionStartRef.current = Date.now();
      }
      setIsRunning(true);
    } else {
      setIsRunning(false);
    }
  };

  const handleReset = () => {
    setIsRunning(false);
    sessionStartRef.current = null;
    setPhase('work');
    setStopwatchSeconds(0);
    setSecondsLeft(workMinutes * 60);
  };

  const handleFinishEarly = async () => {
    if (presetMode === 'STOPWATCH') {
      if (stopwatchSeconds <= 0) return;
      const elapsedMin = Math.max(1, Math.round(stopwatchSeconds / 60));
      setIsRunning(false);
      await completeWorkSession(elapsedMin);
      setStopwatchSeconds(0);
      return;
    }
    if (phase !== 'work') return;
    const elapsedSec = workMinutes * 60 - secondsLeft;
    const elapsedMin = Math.max(1, Math.round(elapsedSec / 60));
    setIsRunning(false);
    await completeWorkSession(elapsedMin);
    setPhase('work');
    setSecondsLeft(workMinutes * 60);
  };

  const handleAmbientChange = (kind: AmbientSoundKind) => {
    setAmbientKind(kind);
    focusAudioEngine.start(kind, volume);
  };

  const handleVolumeChange = (v: number) => {
    setVolume(v);
    focusAudioEngine.setVolume(v);
  };

  // Global weighted average (/20)
  const generalAverage = useMemo(() => {
    if (grades.length === 0) return null;
    const subjectMap = new Map(subjects.map((s) => [s.id, s]));
    const bySub = new Map<string, { wSum: number; wTotal: number }>();
    grades.forEach((g) => {
      const val20 = g.maxScore > 0 ? (g.score / g.maxScore) * 20 : 0;
      const w = g.coefficient || 1;
      const prev = bySub.get(g.subjectId) || { wSum: 0, wTotal: 0 };
      prev.wSum += val20 * w;
      prev.wTotal += w;
      bySub.set(g.subjectId, prev);
    });
    let totalWeighted = 0;
    let totalSubCoeff = 0;
    bySub.forEach((acc, subId) => {
      if (acc.wTotal <= 0) return;
      const subAvg = acc.wSum / acc.wTotal;
      const subCoeff = subjectMap.get(subId)?.coefficient || 1;
      totalWeighted += subAvg * subCoeff;
      totalSubCoeff += subCoeff;
    });
    return totalSubCoeff > 0 ? totalWeighted / totalSubCoeff : null;
  }, [grades, subjects]);

  const todayMinutes = useMemo(() => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const ts = startOfDay.getTime();
    return sessions.filter((s) => s.startedAt >= ts).reduce((acc, s) => acc + s.durationMinutes, 0);
  }, [sessions]);

  const dueCardsCount = useMemo(() => {
    const now = Date.now();
    return flashcards.filter((c) => c.nextReviewAt <= now).length;
  }, [flashcards]);

  const myRank = useMemo(() => {
    const idx = leaderboard.findIndex((entry) => entry.userId === profile.userId);
    return idx >= 0 ? idx + 1 : null;
  }, [leaderboard, profile.userId]);

  const urgentTasksCount = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const weekCutoff = today.getTime() + 7 * 24 * 60 * 60 * 1000;
    return tasks.filter((t) => {
      if (t.status === 'DONE') return false;
      if (t.type === 'EXAM' || t.priority === 'HIGH') return true;
      if (!t.dueDate) return false;
      const ts = new Date(`${t.dueDate}T00:00:00`).getTime();
      return ts <= weekCutoff;
    }).length;
  }, [tasks]);

  const upcomingTasks = useMemo(() => {
    const weight = { HIGH: 0, MEDIUM: 1, LOW: 2 };
    const todayIso = new Date().toISOString().slice(0, 10);
    return tasks
      .filter((t) => {
        if (t.status === 'DONE') return false;
        if (taskFilter === 'QUICK_15') return t.estimatedMinutes <= 15;
        if (taskFilter === 'DEEP_30') return t.estimatedMinutes >= 30;
        if (taskFilter === 'TODAY_PRIORITY') {
          return t.priority === 'HIGH' || (t.dueDate && t.dueDate <= todayIso);
        }
        return true;
      })
      .sort((a, b) => {
        if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
        if (a.dueDate) return -1;
        if (b.dueDate) return 1;
        return weight[a.priority] - weight[b.priority];
      })
      .slice(0, 8);
  }, [tasks, taskFilter]);

  const subjectNameMap = useMemo(() => {
    const map = new Map<string, Subject>();
    subjects.forEach((s) => map.set(s.id, s));
    return map;
  }, [subjects]);

  const recommendedAction = useMemo(() => {
    const openTasks = tasks
      .filter((t) => t.status !== 'DONE')
      .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
    if (openTasks.length > 0) {
      const next = openTasks[0];
      const subName = next.subjectId ? subjectNameMap.get(next.subjectId)?.name : null;
      return {
        label: next.title,
        meta: `${subName ? `${subName} · ` : ''}${next.estimatedMinutes} min${next.dueDate ? ` · échéance ${next.dueDate}` : ''}`,
        actionLabel: 'Ouvrir les devoirs',
        view: 'projects' as WorkspaceView,
      };
    }
    if (dueCardsCount > 0) {
      return {
        label: `Réviser ${dueCardsCount} flashcard${dueCardsCount > 1 ? 's' : ''} due${dueCardsCount > 1 ? 's' : ''}`,
        meta: 'Consolidation mémoire active (SM-2)',
        actionLabel: 'Lancer la révision',
        view: 'flashcards' as WorkspaceView,
      };
    }
    return null;
  }, [tasks, subjectNameMap, dueCardsCount]);

  const handleCompleteTaskWithUndo = async (task: StudyTask) => {
    const prevStatus = task.status;
    await dbService.updateTask(profile, task, { status: 'DONE' });
    setUndoToast({ task, prevStatus });
    window.setTimeout(() => {
      setUndoToast((cur) => (cur?.task.id === task.id ? null : cur));
    }, 6000);
  };

  const handleUndoTaskComplete = async () => {
    if (!undoToast) return;
    await dbService.updateTask(profile, undoToast.task, { status: undoToast.prevStatus });
    setUndoToast(null);
  };

  const handleScratchConvertToTask = async () => {
    const text = ext.scratchpadText.trim();
    if (!text) return;
    const firstLine = text.split('\n')[0].slice(0, 120);
    await dbService.createTask(profile.userId, {
      title: firstLine,
      description: text.slice(0, 900),
      subjectId: selectedSubjectId || null,
      type: 'HOMEWORK',
      priority: 'MEDIUM',
      status: 'TODO',
      dueDate: null,
      estimatedMinutes: 30,
    });
    updateExt((prev) => ({ ...prev, scratchpadText: '' }));
    setScratchFeedback('Converti en devoir.');
    setTimeout(() => setScratchFeedback(null), 3500);
  };

  const handleScratchConvertToNote = async () => {
    const text = ext.scratchpadText.trim();
    if (!text) return;
    const firstLine = text.split('\n')[0].slice(0, 100) || 'Note rapide';
    await dbService.createStudyNote(profile.userId, {
      subjectId: selectedSubjectId || null,
      title: firstLine,
      content: text.slice(0, 20000),
      tags: ['Brouillon'],
    });
    updateExt((prev) => ({ ...prev, scratchpadText: '' }));
    setScratchFeedback('Enregistré comme fiche de cours.');
    setTimeout(() => setScratchFeedback(null), 3500);
  };

  const weeklySubjectProgress = useMemo(() => {
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return subjects.slice(0, 4).map((sub) => {
      const mins = sessions
        .filter((s) => s.subjectId === sub.id && s.startedAt >= weekAgo)
        .reduce((a, s) => a + s.durationMinutes, 0);
      const hoursDone = mins / 60;
      const pct = Math.min(100, Math.round((hoursDone / Math.max(0.5, sub.weeklyGoalHours)) * 100));
      return { sub, hoursDone, pct };
    });
  }, [subjects, sessions]);

  const isWidgetVisible = (id: string) =>
    !hasPremium || custom.visibleWidgets.includes(id as any);

  const displayedClock =
    presetMode === 'STOPWATCH' ? formatTimerClock(stopwatchSeconds) : formatTimerClock(secondsLeft);
  const canSaveNow =
    presetMode === 'STOPWATCH' ? stopwatchSeconds > 0 : phase === 'work' && secondsLeft < workMinutes * 60;
  const currentLevel = Math.floor(profile.xp / 250) + 1;
  const showOnboardingBanner =
    !ext.uiPrefs.hideEmptySections && (subjects.length === 0 || tasks.length === 0 || sessions.length === 0);

  return (
    <div className="space-y-8">
      {/* Editorial Greeting Header (unboxed) */}
      <header className="pb-5 border-b border-[var(--border)] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-[28px] font-semibold tracking-tight text-[var(--text)] leading-tight">
            Bonjour, {profile.fullName}
          </h1>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            {profile.schoolLevel ? `${profile.schoolLevel} · ` : ''}
            Niveau <span className="tabular-nums font-medium text-[var(--text-secondary)]">{currentLevel}</span> ·{' '}
            <span className="tabular-nums">{profile.xp} XP</span>
            {myRank ? (
              <>
                {' '}· Rang <span className="tabular-nums">#{myRank}</span>
              </>
            ) : null}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenNewTask}
            className="px-3 py-1.5 rounded-md text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer whitespace-nowrap"
          >
            + Devoir
          </button>
          <button
            type="button"
            onClick={onOpenNewNote}
            className="px-3 py-1.5 rounded-md text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer whitespace-nowrap"
          >
            + Fiche
          </button>
          <button
            type="button"
            onClick={onOpenNewGrade}
            className="px-3.5 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus size={14} /> Ajouter une note
          </button>
        </div>
      </header>

      {/* Light Onboarding Guide when workspace is starting */}
      {showOnboardingBanner && (
        <section className="px-5 py-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-[var(--text)]">Démarrage rapide de votre espace</p>
            <p className="text-xs text-[var(--text-muted)]">
              Complétez ces repères pour structurer votre semaine d’étude.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => onNavigate('projects')}
              className={`px-2.5 py-1 rounded border cursor-pointer ${
                subjects.length > 0
                  ? 'border-emerald-300 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
                  : 'border-[var(--border)] text-[var(--text)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              {subjects.length > 0 ? '✓ ' : '1. '}Créer une matière
            </button>
            <button
              type="button"
              onClick={onOpenNewTask}
              className={`px-2.5 py-1 rounded border cursor-pointer ${
                tasks.length > 0
                  ? 'border-emerald-300 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
                  : 'border-[var(--border)] text-[var(--text)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              {tasks.length > 0 ? '✓ ' : '2. '}Ajouter un devoir
            </button>
            <button
              type="button"
              onClick={handleToggleRun}
              className={`px-2.5 py-1 rounded border cursor-pointer ${
                sessions.length > 0
                  ? 'border-emerald-300 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
                  : 'border-[var(--border)] text-[var(--text)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              {sessions.length > 0 ? '✓ ' : '3. '}Lancer 1ère session Focus
            </button>
          </div>
        </section>
      )}

      {/* Calm Next Recommended Action Strip */}
      {!ext.uiPrefs.essentialMode && recommendedAction && (
        <section className="px-5 py-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles size={14} className="text-[var(--accent)] shrink-0" />
            <div className="min-w-0 text-xs">
              <span className="text-[var(--text-muted)] mr-1.5">Prochaine action recommandée :</span>
              <span className="font-semibold text-[var(--text)]">{recommendedAction.label}</span>
              <span className="text-[var(--text-muted)] ml-2">({recommendedAction.meta})</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(recommendedAction.view)}
            className="text-xs font-medium text-[var(--accent)] hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            {recommendedAction.actionLabel} <ArrowRight size={12} />
          </button>
        </section>
      )}

      {/* Unified 5-Metric Hairline Strip */}
      {isWidgetVisible('kpis') && (
        <section
          aria-label="Indicateurs clés"
          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border)]"
        >
          <div className="px-5 py-4 flex flex-col justify-between">
            <p className="text-xs text-[var(--text-muted)]">Moyenne générale</p>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <p className="tabular-nums text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text)]">
                {generalAverage !== null ? generalAverage.toFixed(2).replace('.', ',') : '—'}
                <span className="text-xs font-normal text-[var(--text-muted)]"> / 20</span>
              </p>
              <button
                type="button"
                onClick={() => onNavigate('grades')}
                className="text-xs text-[var(--accent)] hover:underline inline-flex items-center gap-0.5 cursor-pointer shrink-0"
              >
                Notes <ArrowRight size={11} />
              </button>
            </div>
          </div>

          <div className="px-5 py-4 flex flex-col justify-between">
            <p className="text-xs text-[var(--text-muted)]">Échéances & examens</p>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <p className="tabular-nums text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text)]">
                {urgentTasksCount}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('projects')}
                className="text-xs text-[var(--accent)] hover:underline inline-flex items-center gap-0.5 cursor-pointer shrink-0"
              >
                Devoirs <ArrowRight size={11} />
              </button>
            </div>
          </div>

          <div className="px-5 py-4 flex flex-col justify-between">
            <p className="text-xs text-[var(--text-muted)]">Étudié aujourd’hui</p>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <p className="tabular-nums text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text)]">
                {formatDuration(todayMinutes)}
              </p>
              <span className="text-xs text-[var(--text-muted)] tabular-nums shrink-0">
                {sessions.length} session{sessions.length > 1 ? 's' : ''}
              </span>
            </div>
          </div>

          <div className="px-5 py-4 flex flex-col justify-between">
            <p className="text-xs text-[var(--text-muted)]">Série active</p>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <p className="tabular-nums text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text)]">
                {profile.streak} j
              </p>
              <span className="text-xs text-[var(--text-muted)] truncate">
                {profile.lastStudyDate || 'À démarrer'}
              </span>
            </div>
          </div>

          <div className="px-5 py-4 flex flex-col justify-between col-span-2 lg:col-span-1">
            <p className="text-xs text-[var(--text-muted)]">Cartes à réviser</p>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <p className="tabular-nums text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text)]">
                {dueCardsCount}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('flashcards')}
                className="text-xs text-[var(--accent)] hover:underline inline-flex items-center gap-0.5 cursor-pointer shrink-0"
              >
                Réviser <ArrowRight size={11} />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Main Split: Calm Focus Timer + Streamlined Audio & Recent Notes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Focus Timer */}
        <section className="lg:col-span-7 p-6 sm:p-7 rounded-lg border border-[var(--border)] bg-[var(--surface)] flex flex-col justify-between space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border)]">
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--text)]">
                Session Focus
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {presetMode === 'STOPWATCH'
                  ? 'Chronomètre libre · enregistrement manuel'
                  : `${phase === 'work' ? 'Concentration' : 'Pause'} · Cycle ${completedCycles + 1} · sauvegarde automatique`}
              </p>
            </div>

            {hasPremium ? (
              <div className="inline-flex flex-wrap items-center gap-1">
                {custom.focusPresets.map((fp, idx) => {
                  const active =
                    presetMode !== 'CUSTOM' &&
                    presetMode !== 'DEEP_90' &&
                    presetMode !== 'STOPWATCH' &&
                    selectedPresetIdx === idx;
                  return (
                    <button
                      key={fp.id}
                      type="button"
                      onClick={() => handleSelectCustomPreset(idx)}
                      className={`px-2.5 py-1 rounded-full text-xs transition-colors cursor-pointer whitespace-nowrap tabular-nums border ${
                        active
                          ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-ink)] font-medium'
                          : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
                      }`}
                    >
                      {fp.workMinutes}/{fp.breakMinutes}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => handleModeChange('DEEP_90')}
                  className={`px-2.5 py-1 rounded-full text-xs transition-colors cursor-pointer whitespace-nowrap tabular-nums border ${
                    presetMode === 'DEEP_90'
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-ink)] font-medium'
                      : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  90/15
                </button>
                <button
                  type="button"
                  onClick={() => handleModeChange('CUSTOM')}
                  className={`px-2.5 py-1 rounded-full text-xs transition-colors cursor-pointer whitespace-nowrap border ${
                    presetMode === 'CUSTOM'
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-ink)] font-medium'
                      : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  Libre
                </button>
                <button
                  type="button"
                  onClick={() => handleModeChange('STOPWATCH')}
                  className={`px-2.5 py-1 rounded-full text-xs transition-colors cursor-pointer whitespace-nowrap border ${
                    presetMode === 'STOPWATCH'
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-ink)] font-medium'
                      : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  Chrono
                </button>
              </div>
            ) : (
              <div className="inline-flex flex-wrap items-center gap-1">
                {([
                  { id: 'POMODORO', label: '25/5' },
                  { id: 'DEEP_50', label: '50/10' },
                  { id: 'DEEP_90', label: '90/15' },
                  { id: 'CUSTOM', label: 'Libre' },
                  { id: 'STOPWATCH', label: 'Chrono' },
                ] as const).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleModeChange(m.id)}
                    className={`px-2.5 py-1 rounded-full text-xs transition-colors cursor-pointer whitespace-nowrap border ${
                      presetMode === m.id
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-ink)] font-medium'
                        : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-center py-1">
            <div className="sm:col-span-5 bg-transparent border-0 p-0">
              <p className="tabular-nums text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--text)] bg-transparent border-0 p-0">
                {displayedClock}
              </p>
              {presetMode !== 'STOPWATCH' && (
                <label className="mt-3 inline-flex items-center gap-2 text-[11px] text-[var(--text-muted)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoCycle}
                    onChange={(e) => setAutoCycle(e.target.checked)}
                    className="accent-[var(--accent)] rounded"
                  />
                  <span>Enchaîner les cycles</span>
                </label>
              )}
              {timerFeedback && (
                <p className="mt-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  {timerFeedback}
                </p>
              )}
            </div>

            <div className="sm:col-span-7 space-y-3">
              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1">
                  Matière travaillée
                </label>
                <select
                  value={selectedSubjectId}
                  onChange={(e) => setSelectedSubjectId(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs text-[var(--text)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                >
                  <option value="">Travail général</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

                <div>
                  <label className="flex items-center justify-between text-xs text-[var(--text-muted)] mb-1">
                    <span>Chapitre ou thème</span>
                  </label>
                  <input
                    type="text"
                    value={chapterLabel}
                    onChange={(e) => setChapterLabel(e.target.value)}
                    placeholder="Ex: Intégration par parties, TD3…"
                    className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs text-[var(--text)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                  />
                </div>

              {presetMode === 'CUSTOM' && (
                <div>
                  <label className="block text-xs text-[var(--text-muted)] mb-1">
                    Durée (minutes)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={180}
                    value={customMinutes}
                    onChange={(e) => handleCustomMinutesChange(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] tabular-nums text-xs text-[var(--text)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                  />
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-4 border-t border-[var(--border)]">
            <button
              type="button"
              onClick={handleToggleRun}
              className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              {isRunning ? <Pause size={14} /> : <Play size={14} />}
              {isRunning ? 'Pause' : 'Démarrer'}
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="px-3 py-2 rounded-md text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw size={13} /> Réinitialiser
            </button>
            {sessions.length > 0 && (
              <button
                type="button"
                onClick={() => setShowSessionsJournal((v) => !v)}
                className="px-3 py-2 rounded-md text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--bg-hover)] cursor-pointer whitespace-nowrap"
              >
                {showSessionsJournal ? 'Masquer journal' : `Journal (${Math.min(sessions.length, 5)})`}
              </button>
            )}
            {canSaveNow && (
              <button
                type="button"
                onClick={handleFinishEarly}
                className="px-3 py-2 rounded-md text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ml-auto"
              >
                <CheckCircle2 size={13} /> Terminer & enregistrer
              </button>
            )}
          </div>

          {showSessionsJournal && sessions.length > 0 && (
            <div className="pt-3 border-t border-[var(--border)] space-y-2">
              <p className="text-xs font-medium text-[var(--text)]">Sessions récentes & Bilan rapide</p>
              <div className="divide-y divide-[var(--border)]">
                {sessions.slice(0, 5).map((s) => {
                  const subName = s.subjectId ? subjectNameMap.get(s.subjectId)?.name || 'Cours' : 'Travail général';
                  const journalNote = ext.sessionJournalNotes[s.id] || '';
                  return (
                    <div key={s.id} className="py-2 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[var(--text)]">
                          {subName} · <span className="tabular-nums">{s.durationMinutes} min</span>
                          {s.chapterLabel ? ` · ${s.chapterLabel}` : ''}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="tabular-nums text-[11px] text-[var(--text-muted)]">
                            {new Date(s.startedAt).toLocaleDateString('fr-FR')}
                          </span>
                          <button
                            type="button"
                            onClick={() => dbService.deleteStudySession(profile.userId, s.id)}
                            aria-label="Supprimer cette session"
                            className="p-1 text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                      <input
                        type="text"
                        value={journalNote}
                        onChange={(e) =>
                          updateExt((prev) => ({
                            ...prev,
                            sessionJournalNotes: {
                              ...prev.sessionJournalNotes,
                              [s.id]: e.target.value,
                            },
                          }))
                        }
                        placeholder="Note après session : ce qui a été compris ou reste à revoir..."
                        className="w-full px-2.5 py-1 rounded border border-[var(--border)] bg-[var(--bg-elevated)] text-[11px] text-[var(--text)]"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Ambient Audio + Discreet Spotify + Recent Notes Snapshot */}
        <section className="lg:col-span-5 p-6 sm:p-7 rounded-lg border border-[var(--border)] bg-[var(--surface)] flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Volume2 size={15} className="text-[var(--accent)]" />
                <h2 className="font-display text-base font-semibold text-[var(--text)]">
                  Ambiance sonore
                </h2>
              </div>
              <span className="tabular-nums text-xs text-[var(--text-muted)]">
                {Math.round(volume * 100)}%
              </span>
            </div>

            {/* Lightweight text/pill sound options (border only on active item) */}
            <div className="flex flex-wrap items-center gap-1.5">
              {([
                { id: 'none', label: 'Silence' },
                { id: 'rain', label: 'Pluie calme' },
                { id: 'wind', label: 'Vent doux' },
                { id: 'whitenoise', label: 'Bruit blanc' },
                { id: 'cafe', label: 'Café neutre' },
                { id: 'neutral_40hz', label: '40 Hz' },
              ] as const).map((sound) => {
                const isActive = ambientKind === sound.id;
                return (
                  <button
                    key={sound.id}
                    type="button"
                    onClick={() => handleAmbientChange(sound.id)}
                    className={`px-2.5 py-1 rounded-full text-xs transition-colors cursor-pointer whitespace-nowrap border ${
                      isActive
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-ink)] font-medium'
                        : 'border-transparent bg-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    {sound.label}
                  </button>
                );
              })}
            </div>

            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => handleVolumeChange(Number(e.target.value))}
              aria-label="Volume ambiance sonore"
              className="w-full h-1.5 accent-[var(--accent)] cursor-pointer"
            />

            <MusicPlayerPanel />

            <SpotifyFocusBlock isDark={theme === 'dark'} />
          </div>

          {/* Quick Scratchpad + Unboxed recent notes & latest grade snapshot */}
          {!ext.uiPrefs.essentialMode && (
            <div className="pt-4 border-t border-[var(--border)] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text)]">
                  <StickyNote size={13} className="text-[var(--text-muted)]" />
                  Brouillon rapide
                </span>
                <div className="flex items-center gap-2">
                  {scratchFeedback && (
                    <span className="text-[11px] text-emerald-700 dark:text-emerald-400">{scratchFeedback}</span>
                  )}
                  <button
                    type="button"
                    disabled={!ext.scratchpadText.trim()}
                    onClick={handleScratchConvertToTask}
                    className="text-[11px] text-[var(--accent)] hover:underline disabled:opacity-40 cursor-pointer"
                  >
                    → Devoir
                  </button>
                  <button
                    type="button"
                    disabled={!ext.scratchpadText.trim()}
                    onClick={handleScratchConvertToNote}
                    className="text-[11px] text-[var(--accent)] hover:underline disabled:opacity-40 cursor-pointer"
                  >
                    → Fiche
                  </button>
                </div>
              </div>
              <textarea
                rows={2}
                value={ext.scratchpadText}
                onChange={(e) =>
                  updateExt((prev) => ({ ...prev, scratchpadText: e.target.value }))
                }
                placeholder="Notez une idée, un théorème ou un rappel à transformer en devoir ou fiche..."
                className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs text-[var(--text)] resize-none focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
              />
            </div>
          )}

          {/* Unboxed recent notes & latest grade snapshot */}
          {(!ext.uiPrefs.hideEmptySections || notes.length > 0 || grades.length > 0) && (
            <div className="pt-4 border-t border-[var(--border)] space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text)]">
                  <FileText size={13} className="text-[var(--text-muted)]" />
                  Fiches récentes ({notes.length})
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('flashcards')}
                  className="text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Tout voir
                </button>
              </div>

              {notes.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  Centralisez vos synthèses de cours par matière.
                </p>
              ) : (
                <div className="divide-y divide-[var(--border)]">
                  {notes.slice(0, 2).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => onNavigate('flashcards')}
                      className="w-full py-2 flex items-center justify-between text-left text-xs hover:text-[var(--accent)] transition-colors cursor-pointer"
                    >
                      <span className="font-medium text-[var(--text)] truncate pr-3">{n.title}</span>
                      <span className="text-[var(--text-muted)] shrink-0">
                        {n.subjectId ? subjectNameMap.get(n.subjectId)?.name || 'Cours' : 'Général'}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-[var(--border)] text-xs">
                <span className="text-[var(--text-muted)]">Dernière note saisie</span>
                {grades[0] ? (
                  <span className="tabular-nums font-medium text-[var(--text)]">
                    {grades[0].score} / {grades[0].maxScore} · {subjectNameMap.get(grades[0].subjectId)?.name || ''}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenNewGrade}
                    className="text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    Saisir une note
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Premium #14: Weekly Subject Goal Hours Progress (flattened, unboxed items) */}
      {!ext.uiPrefs.essentialMode && hasPremium && subjects.length > 0 && isWidgetVisible('weakSubjects') && (
        <section className="p-6 sm:p-7 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-base font-semibold text-[var(--text)]">
                Objectifs hebdomadaires par matière
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('customization')}
              className="text-xs text-[var(--accent)] hover:underline cursor-pointer"
            >
              Personnaliser
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {weeklySubjectProgress.map(({ sub, hoursDone, pct }) => (
              <div key={sub.id} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium truncate text-[var(--text)] pr-2">{sub.name}</span>
                  <span className="tabular-nums text-[var(--text-muted)] shrink-0">
                    {hoursDone.toFixed(1)}h / {sub.weeklyGoalHours}h
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[var(--surface-muted)] overflow-hidden">
                  <div className="h-full" style={{ width: `${pct}%`, backgroundColor: sub.color }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Lanceur rapide de features (#93) */}
      {!ext.uiPrefs.essentialMode && ext.favoriteFeatureIds.length > 0 && (
        <section className="p-6 sm:p-7 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Compass size={15} className="text-[var(--accent)]" />
              <h2 className="font-display text-base font-semibold text-[var(--text)]">
                Lanceur rapide de features
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('features')}
              className="text-xs text-[var(--accent)] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              Explorer les 100 features <ArrowRight size={12} />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {ext.favoriteFeatureIds.slice(0, 6).map((fid) => {
              const feat = getFeatureById(fid);
              if (!feat) return null;
              return (
                <button
                  key={fid}
                  type="button"
                  onClick={() =>
                    onOpenFeature ? onOpenFeature(feat.id) : onNavigate(feat.targetView)
                  }
                  className="px-3.5 py-2.5 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-left transition-colors flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[var(--text)] truncate">
                      <span className="font-mono text-[11px] text-[var(--text-muted)] mr-1.5">
                        #{feat.number}
                      </span>
                      {feat.title}
                    </p>
                  </div>
                  <ArrowRight size={12} className="text-[var(--text-muted)] shrink-0" />
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Upcoming Deadlines & Priority Tasks — harmonized continuous light surface, subtle #E2DFD5 border, no double frame */}
      {isWidgetVisible('upcomingTasks') && (!ext.uiPrefs.hideEmptySections || upcomingTasks.length > 0 || taskFilter !== 'ALL') && (
        <section className="p-6 sm:p-7 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-[var(--border)]">
            <div className="flex items-center gap-2.5">
              <CalendarClock size={16} className="text-[var(--accent)]" />
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--text)]">
                  Prochains devoirs & révisions
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Classés par échéance la plus proche puis par priorité
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {([
                { id: 'ALL', label: 'Tout' },
                { id: 'QUICK_15', label: '≤ 15 min' },
                { id: 'DEEP_30', label: '≥ 30 min' },
                { id: 'TODAY_PRIORITY', label: 'Priorités' },
              ] as const).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTaskFilter(f.id)}
                  className={`px-2 py-1 rounded text-[11px] border cursor-pointer transition-colors ${
                    taskFilter === f.id
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-ink)] font-medium'
                      : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
              {hasPremium && (
                <button
                  type="button"
                  onClick={() => onNavigate('planning')}
                  className="text-xs text-[var(--text-secondary)] hover:text-[var(--text)] hover:underline cursor-pointer whitespace-nowrap ml-1"
                >
                  Planning IA
                </button>
              )}
              <button
                type="button"
                onClick={onOpenNewTask}
                className="px-2.5 py-1.5 rounded-md text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus size={13} /> Ajouter
              </button>
            </div>
          </div>

          {undoToast && (
            <div className="px-3.5 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs flex items-center justify-between gap-3">
              <span className="text-[var(--text-secondary)]">
                Devoir terminé : <span className="font-medium text-[var(--text)]">{undoToast.task.title}</span>
              </span>
              <button
                type="button"
                onClick={handleUndoTaskComplete}
                className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline cursor-pointer"
              >
                <Undo2 size={12} /> Annuler
              </button>
            </div>
          )}

          {upcomingTasks.length === 0 ? (
            <div className="py-6 text-center space-y-1.5">
              <p className="text-sm font-medium text-[var(--text)]">
                Aucun devoir ni contrôle en attente pour ce filtre.
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Ajoutez vos prochains examens ou devoirs pour garder une vue claire de la semaine.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {upcomingTasks.map((task) => {
                const sub = task.subjectId ? subjectNameMap.get(task.subjectId) : null;
                const dueMeta = computeDueLabel(task.dueDate);
                return (
                  <div
                    key={task.id}
                    className="py-3 flex items-center justify-between gap-4 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => handleCompleteTaskWithUndo(task)}
                        title="Marquer comme terminé"
                        className="w-4 h-4 rounded border border-[var(--border-strong)] hover:border-[var(--accent)] flex items-center justify-center text-transparent hover:text-[var(--accent)] transition-colors shrink-0 cursor-pointer"
                      >
                        <CheckCircle2 size={12} />
                      </button>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[var(--text)] truncate">{task.title}</p>
                        <p className="text-xs text-[var(--text-muted)]">
                          {TASK_TYPE_LABELS[task.type || 'HOMEWORK']} · {sub ? sub.name : 'Général'} ·{' '}
                          <span className="tabular-nums">{task.estimatedMinutes} min</span>
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      {dueMeta && (
                        <span
                          className={`tabular-nums text-xs ${
                            dueMeta.urgent
                              ? 'text-amber-700 dark:text-amber-400 font-medium'
                              : 'text-[var(--text-muted)]'
                          }`}
                        >
                          {dueMeta.text}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onNavigate('projects')}
                        className="text-xs text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        Ouvrir
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
