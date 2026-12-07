import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Star,
  Clock,
  ArrowRight,
  X,
  Check,
  Play,
  Pause,
  RotateCcw,
  Plus,
  Trash2,
  Download,
  Volume2,
  VolumeX,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Sparkles,
  ShieldCheck,
  Send,
  Loader2,
  Eye,
  EyeOff,
  CheckCircle2,
  Printer,
  RefreshCw,
} from 'lucide-react';
import {
  AmbientSoundKind,
  BackupRecord,
  ChapterSessionPlan,
  FeedbackCategory,
  Flashcard,
  FlashcardDeck,
  GradeEntry,
  IntensiveRevisionWeek,
  MockExamRecord,
  Profile,
  SpacedReviewPlan,
  StudyMethodId,
  StudyNote,
  StudySession,
  StudyTask,
  Subject,
  WeeklyTemplateSlot,
  WorkspaceView,
} from '../types';
import {
  FEATURE_CATEGORIES,
  FEATURES_CATALOG,
  FeatureCatalogItem,
  FeatureCategoryId,
  getFeatureById,
} from '../services/featuresCatalog';
import { useWorkspaceExtensions } from '../services/workspaceExtensions';
import { dbService } from '../services/database';
import { focusAudioEngine } from '../services/audioEngine';
import { getWeakFlashcards } from '../services/calendarSolver';
import { mergeCustomization } from '../services/planFeatures';
import { AiStatusInfo, fetchAiStatus, getProviderLabel, submitUserFeedback } from '../services/aiService';
import { useMusicPlayer } from './Focus/MusicPlayerContext';
import { MusicPlayerPanel } from './Focus/MusicPlayerPanel';
import { SpotifyFocusBlock } from './Focus/SpotifyFocusBlock';

interface FeaturesViewProps {
  profile: Profile;
  subjects: Subject[];
  grades: GradeEntry[];
  tasks: StudyTask[];
  notes: StudyNote[];
  decks: FlashcardDeck[];
  flashcards: Flashcard[];
  sessions: StudySession[];
  backups: BackupRecord[];
  initialFeatureId?: string | null;
  onClearInitialFeature?: () => void;
  onNavigate: (view: WorkspaceView) => void;
  onOpenPrintableReport?: () => void;
  onOpenCatchUpPlanning?: () => void;
}

const STUDY_METHODS: Array<{
  id: StudyMethodId;
  name: string;
  rythm: string;
  bestFor: string;
  tip: string;
}> = [
  {
    id: 'pomodoro_25_5',
    name: 'Pomodoro Classique',
    rythm: '25 min travail · 5 min pause',
    bestFor: 'Démarrer sans friction, fiches et exercices courts',
    tip: 'Toutes les 4 sessions, prenez une pause longue (15–20 min).',
  },
  {
    id: 'method_52_17',
    name: 'Rythme 52 / 17',
    rythm: '52 min travail · 17 min coupure complète',
    bestFor: 'Devoirs longs, rédaction, annales de niveau élevé',
    tip: 'Coupez totalement les écrans pendant les 17 minutes de pause.',
  },
  {
    id: 'deep_90_15',
    name: 'Deep Work Ultradien',
    rythm: '90 min immersion · 15 min récupération',
    bestFor: 'Sujets complets de mathématiques, physique ou dissertation',
    tip: 'Idéal en début de matinée quand votre énergie est au maximum.',
  },
  {
    id: 'leitner_srs',
    name: 'Répétition Espacée (Leitner / SM-2)',
    rythm: 'Blocs actifs de 15–20 min · rappels ciblés',
    bestFor: 'Définitions, formules, vocabulaire et dates',
    tip: 'Priorisez toujours les cartes dues et fragiles avant le nouveau contenu.',
  },
];

const WEEKDAYS_FR = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

function addDaysIso(baseIso: string, days: number): string {
  const d = new Date(`${baseIso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return baseIso;
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function extractKeyPoints(content: string): string[] {
  const lines = content
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const priority = lines.filter(
    (l) => l.startsWith('#') || l.startsWith('- ') || l.startsWith('* ') || /^\d+\./.test(l) || l.includes('=')
  );
  if (priority.length >= 2) return priority.slice(0, 14);
  return lines.slice(0, 10);
}

export const FeaturesView: React.FC<FeaturesViewProps> = ({
  profile,
  subjects,
  grades,
  tasks,
  notes,
  decks,
  flashcards,
  sessions,
  backups,
  initialFeatureId,
  onClearInitialFeature,
  onNavigate,
  onOpenPrintableReport,
  onOpenCatchUpPlanning,
}) => {
  const { ext, updateExt } = useWorkspaceExtensions(profile.userId);
  const music = useMusicPlayer();
  const custom = useMemo(() => mergeCustomization(profile.customization), [profile.customization]);

  // Catalog filter & selection state
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | FeatureCategoryId>('ALL');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [selectedFeatureId, setSelectedFeatureId] = useState<string | null>(
    () => initialFeatureId || ext.recentFeatureIds[0] || 'f-05'
  );
  const [runnerNotice, setRunnerNotice] = useState<string | null>(null);

  // Interactive Runner States (all unconditional at top level)
  // 1. Multi-subject Stopwatch
  const [swSubjectId, setSwSubjectId] = useState('');
  const [swChapter, setSwChapter] = useState('');
  const [swRunning, setSwRunning] = useState(false);
  const [swSeconds, setSwSeconds] = useState(0);

  // 2. Exam Countdown
  const [examMinutes, setExamMinutes] = useState(60);
  const [examSecLeft, setExamSecLeft] = useState(60 * 60);
  const [examRunning, setExamRunning] = useState(false);
  const [examAlertsTriggered, setExamAlertsTriggered] = useState<string[]>([]);

  // 3. Spaced reading plan form
  const [srSubject, setSrSubject] = useState('');
  const [srTopic, setSrTopic] = useState('');
  const [srStartDate, setSrStartDate] = useState(() => new Date().toISOString().slice(0, 10));

  // 4. Weekly template slot form
  const [wtDay, setWtDay] = useState(0);
  const [wtStart, setWtStart] = useState('18:00');
  const [wtEnd, setWtEnd] = useState('19:30');
  const [wtCat, setWtCat] = useState<WeeklyTemplateSlot['category']>('REVISION');
  const [wtLabel, setWtLabel] = useState('');

  // 5. Chapter session planner form
  const [cpSubjectId, setCpSubjectId] = useState('');
  const [cpChapter, setCpChapter] = useState('');
  const [cpDate, setCpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [cpMinutes, setCpMinutes] = useState(45);

  // 6. Intensive week form
  const [iwTitle, setIwTitle] = useState('');
  const [iwDate, setIwDate] = useState(() => addDaysIso(new Date().toISOString().slice(0, 10), 7));

  // 7. Sandbox Grade Calculator
  const [sbRows, setSbRows] = useState([
    { id: 'r1', label: 'Devoir 1', score: '14', max: '20', coeff: '2' },
    { id: 'r2', label: 'Contrôle 2', score: '16.5', max: '20', coeff: '1' },
  ]);

  // 8. Mention Simulator & Next Grade Calc
  const [simPrudent, setSimPrudent] = useState('11');
  const [simRealist, setSimRealist] = useState('14');
  const [simOptimist, setSimOptimist] = useState('17');
  const [simExamCoeff, setSimExamCoeff] = useState('3');
  const [ngSubjectId, setNgSubjectId] = useState('');
  const [ngTarget, setNgTarget] = useState('15');
  const [ngCoeff, setNgCoeff] = useState('2');

  // 9. Mock Exams Log
  const [meSubject, setMeSubject] = useState('');
  const [meTitle, setMeTitle] = useState('');
  const [meDuration, setMeDuration] = useState(120);
  const [meScore, setMeScore] = useState('13.5');
  const [meMax, setMeMax] = useState('20');
  const [meMistakes, setMeMistakes] = useState('');

  // 10. Weak Cards Mini-Quiz
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizFlipped, setQuizFlipped] = useState(false);

  // 11. Notes key points & condensed version
  const [selectedNoteId, setSelectedNoteId] = useState('');
  const [condensedDraft, setCondensedDraft] = useState('');

  // 12. Quick Formulas & Vocab
  const [fTitle, setFTitle] = useState('');
  const [fExpr, setFExpr] = useState('');
  const [fSubject, setFSubject] = useState('');
  const [hideFormulaExpr, setHideFormulaExpr] = useState(false);
  const [vWord, setVWord] = useState('');
  const [vTrans, setVTrans] = useState('');
  const [vLang, setVLang] = useState('Anglais');
  const [hideVocabTrans, setHideVocabTrans] = useState(false);

  // 13. AI Status & Ambient Sound
  const [aiStatus, setAiStatus] = useState<AiStatusInfo | null>(null);
  const [ambientKind, setAmbientKind] = useState<AmbientSoundKind>('none');
  const [ambientVol, setAmbientVol] = useState(0.45);

  // 14. Quick Feedback
  const [fbCat, setFbCat] = useState<FeedbackCategory>('SUGGESTION');
  const [fbSub, setFbSub] = useState('');
  const [fbMsg, setFbMsg] = useState('');
  const [fbLoading, setFbLoading] = useState(false);

  const runnerPanelRef = useRef<HTMLDivElement | null>(null);

  const notifyRunner = (msg: string) => {
    setRunnerNotice(msg);
    window.setTimeout(() => setRunnerNotice(null), 4000);
  };

  // Sync external initialFeatureId (from Dashboard Quick Launcher or Ctrl+K)
  useEffect(() => {
    if (initialFeatureId) {
      setSelectedFeatureId(initialFeatureId);
      updateExt((prev) => ({
        ...prev,
        recentFeatureIds: [initialFeatureId, ...prev.recentFeatureIds.filter((id) => id !== initialFeatureId)].slice(0, 8),
      }));
      onClearInitialFeature?.();
      runnerPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [initialFeatureId, onClearInitialFeature, updateExt]);

  // Load AI status when runner opens on AI
  const selectedFeature = useMemo(
    () => getFeatureById(selectedFeatureId) || FEATURES_CATALOG[0],
    [selectedFeatureId]
  );

  useEffect(() => {
    if (selectedFeature?.runnerKey === 'ai_quick_preview') {
      fetchAiStatus().then(setAiStatus).catch(() => {});
    }
  }, [selectedFeature?.runnerKey]);

  // Sync note selection for condensed / key points
  useEffect(() => {
    if (!selectedNoteId && notes.length > 0) {
      setSelectedNoteId(notes[0].id);
    }
  }, [notes, selectedNoteId]);

  useEffect(() => {
    if (selectedNoteId) {
      setCondensedDraft(ext.noteCondensedVersions[selectedNoteId] || '');
    }
  }, [selectedNoteId, ext.noteCondensedVersions]);

  // Stopwatch interval
  useEffect(() => {
    if (!swRunning) return;
    const id = window.setInterval(() => setSwSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [swRunning]);

  // Exam countdown interval with milestone chimes
  useEffect(() => {
    if (!examRunning) return;
    const id = window.setInterval(() => {
      setExamSecLeft((prev) => {
        if (prev <= 1) {
          setExamRunning(false);
          focusAudioEngine.playChime();
          setExamAlertsTriggered((a) => (a.includes('Fin du temps') ? a : [...a, 'Fin du temps']));
          return 0;
        }
        const next = prev - 1;
        const halfSec = Math.floor((examMinutes * 60) / 2);
        if (next === halfSec) {
          focusAudioEngine.playChime();
          setExamAlertsTriggered((a) => [...a, 'Mi-temps atteinte']);
        } else if (next === 15 * 60) {
          focusAudioEngine.playChime();
          setExamAlertsTriggered((a) => [...a, '15 min restantes']);
        } else if (next === 5 * 60) {
          focusAudioEngine.playChime();
          setExamAlertsTriggered((a) => [...a, '5 min restantes']);
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [examRunning, examMinutes]);

  const openFeature = (item: FeatureCatalogItem) => {
    setSelectedFeatureId(item.id);
    setRunnerNotice(null);
    updateExt((prev) => ({
      ...prev,
      recentFeatureIds: [item.id, ...prev.recentFeatureIds.filter((id) => id !== item.id)].slice(0, 8),
    }));
    runnerPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const toggleFavorite = (featureId: string) => {
    updateExt((prev) => {
      const exists = prev.favoriteFeatureIds.includes(featureId);
      return {
        ...prev,
        favoriteFeatureIds: exists
          ? prev.favoriteFeatureIds.filter((id) => id !== featureId)
          : [...prev.favoriteFeatureIds, featureId],
      };
    });
  };

  const favoriteSet = useMemo(() => new Set(ext.favoriteFeatureIds), [ext.favoriteFeatureIds]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: FEATURES_CATALOG.length };
    FEATURE_CATEGORIES.forEach((c) => {
      counts[c.id] = FEATURES_CATALOG.filter((f) => f.category === c.id).length;
    });
    return counts;
  }, []);

  const filteredFeatures = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return FEATURES_CATALOG.filter((f) => {
      if (categoryFilter !== 'ALL' && f.category !== categoryFilter) return false;
      if (onlyFavorites && !favoriteSet.has(f.id)) return false;
      if (!q) return true;
      return (
        f.title.toLowerCase().includes(q) ||
        f.summary.toLowerCase().includes(q) ||
        String(f.number).includes(q) ||
        f.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [searchQuery, categoryFilter, onlyFavorites, favoriteSet]);

  const recentFeatures = useMemo(
    () =>
      ext.recentFeatureIds
        .map((id) => getFeatureById(id))
        .filter((item): item is FeatureCatalogItem => Boolean(item)),
    [ext.recentFeatureIds]
  );

  // Common computed metrics used across runners
  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const exemptSet = useMemo(() => new Set(ext.exemptGradeIds), [ext.exemptGradeIds]);
  const todayIso = new Date().toISOString().slice(0, 10);

  const weightedGlobalAverage = useMemo(() => {
    const valid = grades.filter((g) => !exemptSet.has(g.id));
    if (valid.length === 0) return null;
    const bySub = new Map<string, { sum: number; w: number }>();
    valid.forEach((g) => {
      const v20 = g.maxScore > 0 ? (g.score / g.maxScore) * 20 : 0;
      const coeff = g.coefficient || 1;
      const cur = bySub.get(g.subjectId) || { sum: 0, w: 0 };
      cur.sum += v20 * coeff;
      cur.w += coeff;
      bySub.set(g.subjectId, cur);
    });
    let num = 0;
    let den = 0;
    bySub.forEach((acc, subId) => {
      if (acc.w <= 0) return;
      const subCoeff = subjectMap.get(subId)?.coefficient || 1;
      num += (acc.sum / acc.w) * subCoeff;
      den += subCoeff;
    });
    return den > 0 ? num / den : null;
  }, [grades, exemptSet, subjectMap]);

  const weakCards = useMemo(() => getWeakFlashcards(flashcards), [flashcards]);

  const periodsList = useMemo(() => {
    const s = new Set<string>();
    grades.forEach((g) => {
      if (g.period) s.add(g.period);
    });
    return Array.from(s);
  }, [grades]);

  const downloadFile = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // Render interactive runner body for selectedFeature.runnerKey
  const renderInteractiveRunner = () => {
    const key = selectedFeature.runnerKey;

    if (key === 'method_studio') {
      return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {STUDY_METHODS.map((m) => {
            const active = ext.activeStudyMethod === m.id;
            return (
              <div
                key={m.id}
                className={`p-4 rounded-md border transition-colors space-y-2 ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border)] bg-[var(--bg-elevated)]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[var(--text)]">{m.name}</p>
                    <p className="font-mono text-[11px] text-[var(--accent-ink)] mt-0.5">{m.rythm}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      updateExt((prev) => ({ ...prev, activeStudyMethod: m.id }));
                      notifyRunner(`Méthode « ${m.name} » activée par défaut.`);
                    }}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                      active
                        ? 'bg-[var(--accent)] text-white'
                        : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    {active ? 'Active' : 'Activer'}
                  </button>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">{m.bestFor}</p>
                <p className="text-[11px] text-[var(--text-muted)]">{m.tip}</p>
              </div>
            );
          })}
        </div>
      );
    }

    if (key === 'multi_stopwatch') {
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-[11px] text-[var(--text-muted)] mb-1">Matière</label>
              <select
                value={swSubjectId}
                onChange={(e) => setSwSubjectId(e.target.value)}
                className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs text-[var(--text)]"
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
              <label className="block text-[11px] text-[var(--text-muted)] mb-1">Chapitre / Thème</label>
              <input
                type="text"
                value={swChapter}
                onChange={(e) => setSwChapter(e.target.value)}
                placeholder="Ex. Exercices chapitre 3"
                className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs text-[var(--text)]"
              />
            </div>
            <div className="flex items-center justify-between sm:justify-end gap-3">
              <span className="font-mono tabular-nums text-2xl font-semibold text-[var(--text)]">
                {formatClock(swSeconds)}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSwRunning((r) => !r)}
              className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              {swRunning ? <Pause size={13} /> : <Play size={13} />}
              {swRunning ? 'Pause' : 'Démarrer'}
            </button>
            <button
              type="button"
              onClick={() => {
                setSwRunning(false);
                setSwSeconds(0);
              }}
              className="px-3 py-2 rounded-md text-xs border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text)] inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw size={13} /> Zéro
            </button>
            <button
              type="button"
              disabled={swSeconds === 0}
              onClick={async () => {
                const mins = Math.max(1, Math.round(swSeconds / 60));
                const now = Date.now();
                const xp = await dbService.recordStudySession(profile, {
                  subjectId: swSubjectId || null,
                  chapterLabel: swChapter.trim() || null,
                  durationMinutes: mins,
                  mode: 'CUSTOM',
                  startedAt: now - mins * 60 * 1000,
                  endedAt: now,
                });
                setSwRunning(false);
                setSwSeconds(0);
                setSwChapter('');
                notifyRunner(`Session de ${mins} min enregistrée (+${xp} XP).`);
              }}
              className="px-3.5 py-2 rounded-md text-xs font-medium border border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--bg-hover)] disabled:opacity-45 text-[var(--text)] inline-flex items-center gap-1 cursor-pointer"
            >
              <Check size={13} /> Enregistrer session & XP
            </button>
          </div>
        </div>
      );
    }

    if (key === 'focus_breaks') {
      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          <label className="space-y-1">
            <span className="text-[var(--text-secondary)]">Pause longue (minutes)</span>
            <input
              type="number"
              min={5}
              max={60}
              value={ext.uiPrefs.longBreakMinutes}
              onChange={(e) =>
                updateExt((prev) => ({
                  ...prev,
                  uiPrefs: { ...prev.uiPrefs, longBreakMinutes: Math.max(5, Number(e.target.value) || 15) },
                }))
              }
              className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] font-mono tabular-nums text-[var(--text)]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[var(--text-secondary)]">Rappel hydratation (min)</span>
            <input
              type="number"
              min={15}
              max={180}
              value={ext.uiPrefs.hydrationBreakMinutes}
              onChange={(e) =>
                updateExt((prev) => ({
                  ...prev,
                  uiPrefs: {
                    ...prev.uiPrefs,
                    hydrationBreakMinutes: Math.max(15, Number(e.target.value) || 50),
                  },
                }))
              }
              className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] font-mono tabular-nums text-[var(--text)]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[var(--text-secondary)]">Heure de coupure du soir</span>
            <input
              type="number"
              min={17}
              max={23}
              value={ext.uiPrefs.eveningCutoffHour}
              onChange={(e) =>
                updateExt((prev) => ({
                  ...prev,
                  uiPrefs: {
                    ...prev.uiPrefs,
                    eveningCutoffHour: Math.max(17, Math.min(23, Number(e.target.value) || 22)),
                  },
                }))
              }
              className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] font-mono tabular-nums text-[var(--text)]"
            />
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={ext.uiPrefs.focusSoundChime}
              onChange={(e) =>
                updateExt((prev) => ({
                  ...prev,
                  uiPrefs: { ...prev.uiPrefs, focusSoundChime: e.target.checked },
                }))
              }
              className="accent-[var(--accent)]"
            />
            <span className="text-[var(--text)]">Carillon doux en fin de session</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={ext.uiPrefs.essentialMode}
              onChange={(e) =>
                updateExt((prev) => ({
                  ...prev,
                  uiPrefs: { ...prev.uiPrefs, essentialMode: e.target.checked },
                }))
              }
              className="accent-[var(--accent)]"
            />
            <span className="text-[var(--text)]">Mode Essentiel anti-distraction</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={ext.uiPrefs.anonymousLeaderboard}
              onChange={(e) =>
                updateExt((prev) => ({
                  ...prev,
                  uiPrefs: { ...prev.uiPrefs, anonymousLeaderboard: e.target.checked },
                }))
              }
              className="accent-[var(--accent)]"
            />
            <span className="text-[var(--text)]">Mode anonyme au classement</span>
          </label>
        </div>
      );
    }

    if (key === 'session_journal') {
      return sessions.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">
          Aucune session enregistrée pour l’instant. Utilisez le minuteur Focus ou le chronomètre multi-matières.
        </p>
      ) : (
        <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-md bg-[var(--bg-elevated)]">
          {sessions.slice(0, 6).map((s) => {
            const subName = s.subjectId ? subjectMap.get(s.subjectId)?.name || 'Cours' : 'Travail général';
            return (
              <div key={s.id} className="p-3 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-[var(--text)]">
                    {subName} · <span className="tabular-nums">{s.durationMinutes} min</span>
                    {s.chapterLabel ? ` · ${s.chapterLabel}` : ''}
                  </span>
                  <span className="tabular-nums text-[11px] text-[var(--text-muted)]">
                    {new Date(s.startedAt).toLocaleDateString('fr-FR')}
                  </span>
                </div>
                <input
                  type="text"
                  value={ext.sessionJournalNotes[s.id] || ''}
                  onChange={(e) =>
                    updateExt((prev) => ({
                      ...prev,
                      sessionJournalNotes: { ...prev.sessionJournalNotes, [s.id]: e.target.value },
                    }))
                  }
                  placeholder="Note de fin de session : acquis, difficultés ou prochaine étape..."
                  className="w-full px-2.5 py-1.5 rounded border border-[var(--border)] bg-[var(--surface)] text-[11px] text-[var(--text)]"
                />
              </div>
            );
          })}
        </div>
      );
    }

    if (key === 'chapter_planner') {
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end text-xs">
            <select
              value={cpSubjectId}
              onChange={(e) => setCpSubjectId(e.target.value)}
              className="sm:col-span-3 px-2.5 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text)]"
            >
              <option value="">Matière…</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={cpChapter}
              onChange={(e) => setCpChapter(e.target.value)}
              placeholder="Nom du chapitre à planifier…"
              className="sm:col-span-4 px-2.5 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text)]"
            />
            <input
              type="date"
              value={cpDate}
              onChange={(e) => setCpDate(e.target.value)}
              className="sm:col-span-2 px-2 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] font-mono text-[var(--text)]"
            />
            <input
              type="number"
              min={15}
              max={240}
              value={cpMinutes}
              onChange={(e) => setCpMinutes(Math.max(15, Number(e.target.value) || 45))}
              className="sm:col-span-1 px-2 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] font-mono tabular-nums text-[var(--text)]"
            />
            <button
              type="button"
              onClick={() => {
                if (!cpChapter.trim()) return;
                const item: ChapterSessionPlan = {
                  id: `csp_${Date.now()}`,
                  subjectId: cpSubjectId,
                  chapterTitle: cpChapter.trim(),
                  plannedDate: cpDate,
                  durationMinutes: cpMinutes,
                  done: false,
                };
                updateExt((prev) => ({
                  ...prev,
                  chapterSessionPlans: [item, ...prev.chapterSessionPlans],
                }));
                setCpChapter('');
                notifyRunner('Session de chapitre ajoutée.');
              }}
              className="sm:col-span-2 px-3 py-2 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold cursor-pointer"
            >
              Planifier
            </button>
          </div>
          {ext.chapterSessionPlans.length > 0 && (
            <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-md bg-[var(--bg-elevated)]">
              {ext.chapterSessionPlans.map((plan) => (
                <div key={plan.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer min-w-0">
                    <input
                      type="checkbox"
                      checked={plan.done}
                      onChange={() =>
                        updateExt((prev) => ({
                          ...prev,
                          chapterSessionPlans: prev.chapterSessionPlans.map((p) =>
                            p.id === plan.id ? { ...p, done: !p.done } : p
                          ),
                        }))
                      }
                      className="accent-[var(--accent)]"
                    />
                    <span className={plan.done ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text)] font-medium'}>
                      {plan.chapterTitle}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      ({plan.subjectId ? subjectMap.get(plan.subjectId)?.name || 'Matière' : 'Général'} · {plan.plannedDate} · {plan.durationMinutes} min)
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      updateExt((prev) => ({
                        ...prev,
                        chapterSessionPlans: prev.chapterSessionPlans.filter((p) => p.id !== plan.id),
                      }))
                    }
                    className="text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (key === 'weekly_template') {
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-end text-xs">
            <select
              value={wtDay}
              onChange={(e) => setWtDay(Number(e.target.value))}
              className="sm:col-span-2 px-2 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text)]"
            >
              {WEEKDAYS_FR.map((d, idx) => (
                <option key={d} value={idx}>
                  {d}
                </option>
              ))}
            </select>
            <input
              type="time"
              value={wtStart}
              onChange={(e) => setWtStart(e.target.value)}
              className="sm:col-span-2 px-2 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] font-mono text-[var(--text)]"
            />
            <input
              type="time"
              value={wtEnd}
              onChange={(e) => setWtEnd(e.target.value)}
              className="sm:col-span-2 px-2 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] font-mono text-[var(--text)]"
            />
            <select
              value={wtCat}
              onChange={(e) => setWtCat(e.target.value as WeeklyTemplateSlot['category'])}
              className="sm:col-span-2 px-2 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text)]"
            >
              <option value="COURSE">Cours</option>
              <option value="REVISION">Révision</option>
              <option value="SPORT">Sport</option>
              <option value="REST">Repos</option>
            </select>
            <input
              type="text"
              value={wtLabel}
              onChange={(e) => setWtLabel(e.target.value)}
              placeholder="Libellé créneau…"
              className="sm:col-span-2 px-2.5 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text)]"
            />
            <button
              type="button"
              onClick={() => {
                if (!wtLabel.trim()) return;
                const slot: WeeklyTemplateSlot = {
                  id: `wts_${Date.now()}`,
                  dayIndex: wtDay,
                  startTime: wtStart,
                  endTime: wtEnd,
                  category: wtCat,
                  label: wtLabel.trim(),
                };
                updateExt((prev) => ({
                  ...prev,
                  weeklyTemplateSlots: [...prev.weeklyTemplateSlots, slot].sort(
                    (a, b) => a.dayIndex - b.dayIndex || a.startTime.localeCompare(b.startTime)
                  ),
                }));
                setWtLabel('');
                notifyRunner('Créneau hebdomadaire enregistré.');
              }}
              className="sm:col-span-2 px-3 py-2 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold cursor-pointer"
            >
              Ajouter
            </button>
          </div>
          {ext.weeklyTemplateSlots.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              Ajoutez vos créneaux fixes de la semaine pour structurer votre rythme de travail.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-md bg-[var(--bg-elevated)]">
              {ext.weeklyTemplateSlots.map((slot) => (
                <div key={slot.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2.5">
                    <span className="font-medium text-[var(--text)] w-20">{WEEKDAYS_FR[slot.dayIndex]}</span>
                    <span className="font-mono tabular-nums text-[var(--text-muted)]">
                      {slot.startTime}–{slot.endTime}
                    </span>
                    <span className="px-2 py-0.5 rounded border border-[var(--border)] text-[10px] text-[var(--text-secondary)]">
                      {slot.category}
                    </span>
                    <span className="text-[var(--text)]">{slot.label}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateExt((prev) => ({
                        ...prev,
                        weeklyTemplateSlots: prev.weeklyTemplateSlots.filter((s) => s.id !== slot.id),
                      }))
                    }
                    className="text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (key === 'planning_summary') {
      const openTasks = tasks.filter((t) => t.status !== 'DONE').slice(0, 5);
      return (
        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[var(--text-secondary)]">
              <strong className="text-[var(--text)] tabular-nums">{tasks.filter((t) => t.status !== 'DONE').length}</strong> tâche(s) ouverte(s) ·{' '}
              <strong className="text-[var(--text)] tabular-nums">{custom.blockedWindows.length}</strong> fenêtre(s) bloquée(s)
            </p>
            <div className="flex items-center gap-2">
              {onOpenCatchUpPlanning && (
                <button
                  type="button"
                  onClick={onOpenCatchUpPlanning}
                  className="px-3 py-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw size={12} /> Mode rattrapage
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('planning')}
                className="px-3.5 py-1.5 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold cursor-pointer"
              >
                Générer mon planning
              </button>
            </div>
          </div>
          {openTasks.length > 0 && (
            <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-md bg-[var(--bg-elevated)]">
              {openTasks.map((t) => (
                <div key={t.id} className="px-3 py-2 flex items-center justify-between">
                  <span className="font-medium text-[var(--text)] truncate pr-2">{t.title}</span>
                  <span className="font-mono tabular-nums text-[11px] text-[var(--text-muted)] shrink-0">
                    {t.estimatedMinutes} min · {t.dueDate || 'Sans date'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (key === 'exam_countdown') {
      return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <label className="text-xs text-[var(--text-secondary)]">
                Durée épreuve (min)
                <input
                  type="number"
                  min={15}
                  max={360}
                  disabled={examRunning}
                  value={examMinutes}
                  onChange={(e) => {
                    const v = Math.max(15, Math.min(360, Number(e.target.value) || 60));
                    setExamMinutes(v);
                    setExamSecLeft(v * 60);
                    setExamAlertsTriggered([]);
                  }}
                  className="ml-2 w-20 px-2.5 py-1.5 rounded border border-[var(--border)] bg-[var(--bg-elevated)] font-mono tabular-nums text-[var(--text)]"
                />
              </label>
            </div>
            <p className="font-mono tabular-nums text-3xl font-semibold text-[var(--text)]">
              {formatClock(examSecLeft)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setExamRunning((r) => !r)}
              className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              {examRunning ? <Pause size={13} /> : <Play size={13} />}
              {examRunning ? 'Pause' : 'Démarrer l’épreuve'}
            </button>
            <button
              type="button"
              onClick={() => {
                setExamRunning(false);
                setExamSecLeft(examMinutes * 60);
                setExamAlertsTriggered([]);
              }}
              className="px-3 py-2 rounded-md text-xs border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text)] cursor-pointer"
            >
              Réinitialiser
            </button>
            <span className="text-[11px] text-[var(--text-muted)]">
              Paliers sonores : Mi-temps, 15 min, 5 min et fin.
            </span>
          </div>
          {examAlertsTriggered.length > 0 && (
            <p className="text-xs text-[var(--accent-ink)]">
              Alertes déclenchées : {examAlertsTriggered.join(' · ')}
            </p>
          )}
        </div>
      );
    }

    if (key === 'spaced_reading') {
      const offsets = [1, 3, 7, 14, 30];
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end text-xs">
            <input
              type="text"
              value={srSubject}
              onChange={(e) => setSrSubject(e.target.value)}
              placeholder="Matière (ex. Anatomie, Maths)"
              className="sm:col-span-3 px-2.5 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text)]"
            />
            <input
              type="text"
              value={srTopic}
              onChange={(e) => setSrTopic(e.target.value)}
              placeholder="Chapitre / Cours étudié aujourd’hui…"
              className="sm:col-span-5 px-2.5 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text)]"
            />
            <input
              type="date"
              value={srStartDate}
              onChange={(e) => setSrStartDate(e.target.value)}
              className="sm:col-span-2 px-2 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] font-mono text-[var(--text)]"
            />
            <button
              type="button"
              onClick={() => {
                if (!srTopic.trim()) return;
                const item: SpacedReviewPlan = {
                  id: `sr_${Date.now()}`,
                  subjectName: srSubject.trim() || 'Général',
                  topic: srTopic.trim(),
                  startDate: srStartDate,
                  doneOffsets: [],
                };
                updateExt((prev) => ({
                  ...prev,
                  spacedReviews: [item, ...prev.spacedReviews],
                }));
                setSrTopic('');
                notifyRunner('Cycle de relectures J+1 / J+3 / J+7 / J+14 / J+30 créé.');
              }}
              className="sm:col-span-2 px-3 py-2 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold cursor-pointer"
            >
              Créer cycle
            </button>
          </div>

          {ext.spacedReviews.length > 0 && (
            <div className="space-y-2.5">
              {ext.spacedReviews.map((sr) => (
                <div
                  key={sr.id}
                  className="p-3 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-semibold text-[var(--text)]">{sr.topic}</span>
                      <span className="text-[var(--text-muted)] ml-2">
                        {sr.subjectName} · J0 : {sr.startDate}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateExt((prev) => ({
                          ...prev,
                          spacedReviews: prev.spacedReviews.filter((x) => x.id !== sr.id),
                        }))
                      }
                      className="text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {offsets.map((off) => {
                      const done = sr.doneOffsets.includes(off);
                      const targetDate = addDaysIso(sr.startDate, off);
                      return (
                        <button
                          key={off}
                          type="button"
                          onClick={() =>
                            updateExt((prev) => ({
                              ...prev,
                              spacedReviews: prev.spacedReviews.map((x) =>
                                x.id === sr.id
                                  ? {
                                      ...x,
                                      doneOffsets: done
                                        ? x.doneOffsets.filter((o) => o !== off)
                                        : [...x.doneOffsets, off],
                                    }
                                  : x
                              ),
                            }))
                          }
                          className={`px-2.5 py-1 rounded border font-mono text-[11px] cursor-pointer ${
                            done
                              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 line-through'
                              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
                          }`}
                        >
                          J+{off} ({targetDate.slice(5)})
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (key === 'intensive_week') {
      const createIntensiveWeek = () => {
        if (!iwTitle.trim()) return;
        const pool = subjects.length > 0 ? subjects.map((s) => s.name) : ['Matière principale', 'Annales & Exercices'];
        const slots: IntensiveRevisionWeek['slots'] = [];
        for (let dayOffset = -6; dayOffset <= 0; dayOffset++) {
          const date = addDaysIso(iwDate, dayOffset);
          const subName = pool[Math.abs(dayOffset) % pool.length];
          slots.push({
            id: `iw_${Date.now()}_${dayOffset}`,
            date,
            subjectName: subName,
            focus:
              dayOffset === 0
                ? 'Relecture légère formules & repos avant épreuve'
                : dayOffset >= -2
                ? 'Annales chronométrées & correction ciblée'
                : 'Synthèse fiches + flashcards points faibles',
            minutes: dayOffset === 0 ? 45 : 90,
            done: false,
          });
        }
        const week: IntensiveRevisionWeek = {
          id: `iweek_${Date.now()}`,
          examTitle: iwTitle.trim(),
          examDate: iwDate,
          subjectNames: pool,
          slots,
        };
        updateExt((prev) => ({ ...prev, intensiveWeeks: [week, ...prev.intensiveWeeks] }));
        setIwTitle('');
        notifyRunner('Semaine de révision intensive générée sur 7 jours.');
      };

      return (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end text-xs">
            <input
              type="text"
              value={iwTitle}
              onChange={(e) => setIwTitle(e.target.value)}
              placeholder="Nom du concours / partiel (ex. Partiels S2)…"
              className="sm:col-span-6 px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text)]"
            />
            <input
              type="date"
              value={iwDate}
              onChange={(e) => setIwDate(e.target.value)}
              className="sm:col-span-3 px-2.5 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] font-mono text-[var(--text)]"
            />
            <button
              type="button"
              onClick={createIntensiveWeek}
              className="sm:col-span-3 px-3 py-2 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold cursor-pointer"
            >
              Générer 7 jours
            </button>
          </div>
          {ext.intensiveWeeks.map((week) => (
            <div
              key={week.id}
              className="p-3.5 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] space-y-2 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--text)]">
                  {week.examTitle} · Examen le {week.examDate}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    updateExt((prev) => ({
                      ...prev,
                      intensiveWeeks: prev.intensiveWeeks.filter((w) => w.id !== week.id),
                    }))
                  }
                  className="text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                >
                  <Trash2 size={13} />
                </button>
              </div>
              <div className="divide-y divide-[var(--border)]">
                {week.slots.map((sl) => (
                  <label key={sl.id} className="py-1.5 flex items-center justify-between gap-2 cursor-pointer">
                    <span className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={sl.done}
                        onChange={() =>
                          updateExt((prev) => ({
                            ...prev,
                            intensiveWeeks: prev.intensiveWeeks.map((w) =>
                              w.id === week.id
                                ? {
                                    ...w,
                                    slots: w.slots.map((x) => (x.id === sl.id ? { ...x, done: !x.done } : x)),
                                  }
                                : w
                            ),
                          }))
                        }
                        className="accent-[var(--accent)]"
                      />
                      <span className="font-mono text-[11px] text-[var(--text-muted)]">{sl.date.slice(5)}</span>
                      <span className={sl.done ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text)]'}>
                        <strong>{sl.subjectName}</strong> · {sl.focus}
                      </span>
                    </span>
                    <span className="font-mono text-[11px] text-[var(--text-muted)]">{sl.minutes} min</span>
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      );
    }

    if (key === 'routine_preview') {
      return (
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[var(--text-secondary)]">Énergie du jour :</span>
            {([
              { id: 'LOW', label: 'Calme / Fatigué' },
              { id: 'MEDIUM', label: 'Équilibrée' },
              { id: 'HIGH', label: 'Haute énergie' },
            ] as const).map((lvl) => (
              <button
                key={lvl.id}
                type="button"
                onClick={() =>
                  updateExt((prev) => ({
                    ...prev,
                    dayCheckIn: { ...prev.dayCheckIn, date: todayIso, energy: lvl.id },
                  }))
                }
                className={`px-3 py-1 rounded-full border cursor-pointer ${
                  ext.dayCheckIn.energy === lvl.id
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)] font-medium'
                    : 'border-[var(--border)] text-[var(--text-muted)]'
                }`}
              >
                {lvl.label}
              </button>
            ))}
          </div>
          <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-md bg-[var(--bg-elevated)]">
            {ext.dailyRoutine.map((r) => (
              <label key={r.id} className="px-3 py-2 flex items-center justify-between gap-2 cursor-pointer">
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={r.done}
                    onChange={() =>
                      updateExt((prev) => ({
                        ...prev,
                        dailyRoutine: prev.dailyRoutine.map((x) => (x.id === r.id ? { ...x, done: !x.done } : x)),
                      }))
                    }
                    className="accent-[var(--accent)]"
                  />
                  <span className={r.done ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text)]'}>
                    {r.label}
                  </span>
                </span>
                <span className="text-[10px] font-mono text-[var(--text-muted)]">{r.period}</span>
              </label>
            ))}
          </div>
        </div>
      );
    }

    if (key === 'grade_sandbox') {
      let sum = 0;
      let den = 0;
      sbRows.forEach((r) => {
        const s = Number(r.score);
        const m = Math.max(1, Number(r.max) || 20);
        const c = Math.max(0.1, Number(r.coeff) || 1);
        if (!Number.isNaN(s)) {
          sum += (s / m) * 20 * c;
          den += c;
        }
      });
      const avg = den > 0 ? sum / den : null;
      return (
        <div className="space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-[var(--text-secondary)]">Moyenne simulée (sans écriture en base) :</span>
            <span className="font-mono tabular-nums text-lg font-bold text-[var(--accent-ink)]">
              {avg !== null ? `${avg.toFixed(2)} / 20` : '—'}
            </span>
          </div>
          <div className="space-y-2">
            {sbRows.map((row) => (
              <div key={row.id} className="grid grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  value={row.label}
                  onChange={(e) =>
                    setSbRows((prev) => prev.map((x) => (x.id === row.id ? { ...x, label: e.target.value } : x)))
                  }
                  className="col-span-5 px-2.5 py-1.5 rounded border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text)]"
                />
                <input
                  type="number"
                  step="0.25"
                  value={row.score}
                  onChange={(e) =>
                    setSbRows((prev) => prev.map((x) => (x.id === row.id ? { ...x, score: e.target.value } : x)))
                  }
                  className="col-span-2 px-2 py-1.5 rounded border border-[var(--border)] bg-[var(--bg-elevated)] font-mono tabular-nums text-[var(--text)]"
                />
                <input
                  type="number"
                  value={row.max}
                  onChange={(e) =>
                    setSbRows((prev) => prev.map((x) => (x.id === row.id ? { ...x, max: e.target.value } : x)))
                  }
                  className="col-span-2 px-2 py-1.5 rounded border border-[var(--border)] bg-[var(--bg-elevated)] font-mono tabular-nums text-[var(--text)]"
                />
                <input
                  type="number"
                  step="0.5"
                  value={row.coeff}
                  onChange={(e) =>
                    setSbRows((prev) => prev.map((x) => (x.id === row.id ? { ...x, coeff: e.target.value } : x)))
                  }
                  className="col-span-2 px-2 py-1.5 rounded border border-[var(--border)] bg-[var(--bg-elevated)] font-mono tabular-nums text-[var(--text)]"
                />
                <button
                  type="button"
                  onClick={() => setSbRows((prev) => prev.filter((x) => x.id !== row.id))}
                  className="col-span-1 text-[var(--text-muted)] hover:text-red-600 flex justify-center cursor-pointer"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() =>
              setSbRows((prev) => [
                ...prev,
                { id: `r_${Date.now()}`, label: `Épreuve ${prev.length + 1}`, score: '15', max: '20', coeff: '1' },
              ])
            }
            className="px-3 py-1.5 rounded border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text)] inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus size={12} /> Ajouter une ligne
          </button>
        </div>
      );
    }

    if (key === 'next_grade_calc') {
      const target = Math.max(0, Math.min(20, Number(ngTarget) || 15));
      const nextC = Math.max(0.1, Number(ngCoeff) || 1);
      const pool = grades.filter((g) => !exemptSet.has(g.id) && (!ngSubjectId || g.subjectId === ngSubjectId));
      let curSum = 0;
      let curW = 0;
      pool.forEach((g) => {
        const subC = ngSubjectId ? 1 : subjectMap.get(g.subjectId)?.coefficient || 1;
        const w = (g.coefficient || 1) * subC;
        curSum += (g.maxScore > 0 ? (g.score / g.maxScore) * 20 : 0) * w;
        curW += w;
      });
      const currentAvg = curW > 0 ? curSum / curW : null;
      const effNextW = ngSubjectId ? nextC : nextC * (subjects[0]?.coefficient || 1);
      const needed = curW === 0 ? target : (target * (curW + effNextW) - curSum) / effNextW;
      return (
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={ngSubjectId}
              onChange={(e) => setNgSubjectId(e.target.value)}
              className="px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text)]"
            >
              <option value="">Moyenne générale</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <label className="flex items-center justify-between px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)]">
              <span className="text-[var(--text-muted)]">Cible /20</span>
              <input
                type="number"
                step="0.5"
                min={0}
                max={20}
                value={ngTarget}
                onChange={(e) => setNgTarget(e.target.value)}
                className="w-16 text-right font-mono tabular-nums bg-transparent text-[var(--text)]"
              />
            </label>
            <label className="flex items-center justify-between px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)]">
              <span className="text-[var(--text-muted)]">Coeff. prochain DS</span>
              <input
                type="number"
                step="0.5"
                min={0.5}
                max={20}
                value={ngCoeff}
                onChange={(e) => setNgCoeff(e.target.value)}
                className="w-16 text-right font-mono tabular-nums bg-transparent text-[var(--text)]"
              />
            </label>
          </div>
          <div className="p-4 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[var(--text-muted)]">
                Moyenne actuelle :{' '}
                <strong className="font-mono text-[var(--text)]">
                  {currentAvg !== null ? `${currentAvg.toFixed(2)} / 20` : 'Aucune note'}
                </strong>
              </p>
              <p className="text-sm font-semibold text-[var(--text)] mt-1">
                Note requise au prochain contrôle :{' '}
                <span className="font-mono tabular-nums text-[var(--accent-ink)]">
                  {needed > 20 ? `> 20 (${needed.toFixed(2)})` : needed < 0 ? '0,00 / 20 (déjà acquis)' : `${needed.toFixed(2)} / 20`}
                </span>
              </p>
            </div>
          </div>
        </div>
      );
    }

    if (key === 'mention_simulator') {
      const base = weightedGlobalAverage ?? 12;
      const baseCoeff = subjects.reduce((a, s) => a + (s.coefficient || 1), 0) || 4;
      const nextW = Math.max(1, Number(simExamCoeff) || 2);
      const calc = (val: string) => {
        const n = Math.max(0, Math.min(20, Number(val) || 0));
        const res = (base * baseCoeff + n * nextW) / (baseCoeff + nextW);
        const mention =
          res >= 16 ? 'Très Bien' : res >= 14 ? 'Bien' : res >= 12 ? 'Assez Bien' : res >= 10 ? 'Validé' : 'À consolider';
        return { res, mention };
      };
      const items = [
        { label: 'Prudent', val: simPrudent, set: setSimPrudent, out: calc(simPrudent) },
        { label: 'Réaliste', val: simRealist, set: setSimRealist, out: calc(simRealist) },
        { label: 'Optimiste', val: simOptimist, set: setSimOptimist, out: calc(simOptimist) },
      ];
      return (
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[var(--text-secondary)]">
              Base actuelle : <strong className="font-mono text-[var(--text)]">{base.toFixed(2)} / 20</strong>
            </span>
            <label className="flex items-center gap-2">
              <span className="text-[var(--text-muted)]">Poids des prochaines épreuves</span>
              <input
                type="number"
                min={1}
                max={30}
                value={simExamCoeff}
                onChange={(e) => setSimExamCoeff(e.target.value)}
                className="w-16 px-2 py-1 rounded border border-[var(--border)] bg-[var(--bg-elevated)] font-mono tabular-nums text-[var(--text)]"
              />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {items.map((it) => (
              <div key={it.label} className="p-3.5 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--text)]">{it.label}</span>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    step={0.5}
                    value={it.val}
                    onChange={(e) => it.set(e.target.value)}
                    className="w-16 px-2 py-0.5 rounded border border-[var(--border)] bg-[var(--surface)] font-mono text-right text-[var(--text)]"
                  />
                </div>
                <p className="font-mono tabular-nums text-lg font-bold text-[var(--accent-ink)]">
                  {it.out.res.toFixed(2)} / 20
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">Mention : {it.out.mention}</p>
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (key === 'weak_subjects_impact') {
      const ranked = subjects
        .map((sub) => {
          const list = grades.filter((g) => g.subjectId === sub.id && !exemptSet.has(g.id));
          let s = 0;
          let w = 0;
          list.forEach((g) => {
            const c = g.coefficient || 1;
            s += (g.maxScore > 0 ? (g.score / g.maxScore) * 20 : 0) * c;
            w += c;
          });
          const avg = w > 0 ? s / w : null;
          const gap = avg !== null ? sub.targetAverage - avg : 0;
          const impact = (sub.coefficient || 1) * Math.max(0.5, gap);
          return { sub, avg, gap, impact };
        })
        .sort((a, b) => b.impact - a.impact);

      return ranked.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">Créez vos matières dans Devoirs & Matières pour classer leur impact.</p>
      ) : (
        <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-md bg-[var(--bg-elevated)] text-xs">
          {ranked.map((r) => (
            <div key={r.sub.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-[var(--text)]">{r.sub.name}</p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Coeff. {r.sub.coefficient} · Objectif {r.sub.targetAverage}/20
                </p>
              </div>
              <div className="text-right font-mono tabular-nums">
                <p className="font-semibold text-[var(--text)]">
                  {r.avg !== null ? `${r.avg.toFixed(2)} / 20` : 'Sans note'}
                </p>
                <p className="text-[11px] text-[var(--accent-ink)]">Impact priorité : {r.impact.toFixed(1)}</p>
              </div>
            </div>
          ))}
        </div>
      );
    }

    if (key === 'mock_exams') {
      return (
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
            <input
              type="text"
              value={meSubject}
              onChange={(e) => setMeSubject(e.target.value)}
              placeholder="Matière"
              className="sm:col-span-3 px-2.5 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text)]"
            />
            <input
              type="text"
              value={meTitle}
              onChange={(e) => setMeTitle(e.target.value)}
              placeholder="Sujet / Annale (ex. Concours Blanc 2024)"
              className="sm:col-span-4 px-2.5 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text)]"
            />
            <input
              type="number"
              value={meScore}
              onChange={(e) => setMeScore(e.target.value)}
              placeholder="Note"
              className="sm:col-span-2 px-2 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] font-mono text-[var(--text)]"
            />
            <input
              type="number"
              value={meDuration}
              onChange={(e) => setMeDuration(Number(e.target.value) || 120)}
              placeholder="Min"
              className="sm:col-span-1 px-2 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] font-mono text-[var(--text)]"
            />
            <button
              type="button"
              onClick={() => {
                if (!meTitle.trim()) return;
                const rec: MockExamRecord = {
                  id: `me_${Date.now()}`,
                  subjectName: meSubject.trim() || 'Général',
                  title: meTitle.trim(),
                  date: todayIso,
                  durationMinutes: meDuration,
                  score: Number(meScore) || 0,
                  maxScore: Math.max(1, Number(meMax) || 20),
                  mistakes: meMistakes.trim(),
                };
                updateExt((prev) => ({ ...prev, mockExamsLog: [rec, ...prev.mockExamsLog] }));
                setMeTitle('');
                setMeMistakes('');
                notifyRunner('Annale / examen blanc enregistré.');
              }}
              className="sm:col-span-2 px-3 py-2 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold cursor-pointer"
            >
              Enregistrer
            </button>
          </div>
          <input
            type="text"
            value={meMistakes}
            onChange={(e) => setMeMistakes(e.target.value)}
            placeholder="Erreurs à corriger / points perdus (analyse post-épreuve)…"
            className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text)]"
          />
          {ext.mockExamsLog.length > 0 && (
            <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-md bg-[var(--bg-elevated)]">
              {ext.mockExamsLog.map((m) => (
                <div key={m.id} className="px-3.5 py-2.5 flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[var(--text)]">
                      {m.title} · <span className="font-mono text-[var(--accent-ink)]">{m.score}/{m.maxScore}</span>
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {m.subjectName} · {m.date} · {m.durationMinutes} min
                    </p>
                    {m.mistakes && <p className="text-[11px] text-[var(--text-secondary)] mt-1">{m.mistakes}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateExt((prev) => ({
                        ...prev,
                        mockExamsLog: prev.mockExamsLog.filter((x) => x.id !== m.id),
                      }))
                    }
                    className="text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (key === 'period_archiver') {
      return periodsList.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">Aucune période de notes enregistrée pour le moment.</p>
      ) : (
        <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-md bg-[var(--bg-elevated)] text-xs">
          {periodsList.map((p) => {
            const archived = ext.archivedPeriods.includes(p);
            const items = grades.filter((g) => g.period === p && !exemptSet.has(g.id));
            return (
              <div key={p} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div>
                  <span className="font-semibold text-[var(--text)]">{p}</span>
                  <span className="text-[var(--text-muted)] ml-2 tabular-nums">({items.length} note(s))</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateExt((prev) => ({
                      ...prev,
                      archivedPeriods: archived
                        ? prev.archivedPeriods.filter((x) => x !== p)
                        : [...prev.archivedPeriods, p],
                    }))
                  }
                  className={`px-3 py-1 rounded border text-[11px] cursor-pointer ${
                    archived
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
                  }`}
                >
                  {archived ? 'Restaurer' : 'Archiver la période'}
                </button>
              </div>
            );
          })}
        </div>
      );
    }

    if (key === 'grades_summary' || key === 'grading_rules_preview') {
      return (
        <div className="space-y-3 text-xs">
          <div className="p-3.5 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[var(--text-muted)]">Moyenne générale pondérée</p>
              <p className="font-mono tabular-nums text-lg font-bold text-[var(--text)]">
                {weightedGlobalAverage !== null ? `${weightedGlobalAverage.toFixed(2)} / 20` : '—'}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[var(--text-muted)]">Règles de pondération</p>
              <p className="font-mono text-[var(--text)]">
                DS ×{custom.gradingRules.typeWeights.DS} · EXAM ×{custom.gradingRules.typeWeights.EXAM} · Seuil {custom.gradingRules.minPassingScore}/20
              </p>
            </div>
          </div>
          <p className="text-[var(--text-muted)]">
            {grades.length} note(s) enregistrée(s) · {ext.exemptGradeIds.length} note(s) marquée(s) dispensée(s).
          </p>
        </div>
      );
    }

    if (key === 'printable_trigger') {
      return (
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <p className="text-[var(--text-secondary)]">
            Générez immédiatement votre relevé académique structuré prêt pour impression ou export PDF.
          </p>
          <button
            type="button"
            onClick={() => onOpenPrintableReport?.()}
            className="px-4 py-2 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer size={14} /> Ouvrir le bilan PDF / Imprimable
          </button>
        </div>
      );
    }

    if (key === 'quick_exports') {
      return (
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <button
            type="button"
            onClick={() => {
              const payload = {
                version: 2,
                exportedAt: Date.now(),
                subjects,
                grades,
                tasks,
                studyNotes: notes,
                flashcardDecks: decks,
                flashcards,
                sessions,
                extensions: ext,
              };
              downloadFile(`evo-study-export-${todayIso}.json`, JSON.stringify(payload, null, 2), 'application/json');
              notifyRunner('Archive JSON complète téléchargée.');
            }}
            className="px-3.5 py-2 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download size={13} /> Export JSON complet
          </button>
          <button
            type="button"
            onClick={() => {
              const rows = [
                'Date;Matiere;Intitule;Type;Note;Bareme;Coeff;Periode',
                ...grades.map((g) => {
                  const subName = subjectMap.get(g.subjectId)?.name || 'Matière';
                  return `"${g.date}";"${subName}";"${g.title.replace(/"/g, '""')}";"${g.assessmentType}";"${g.score}";"${g.maxScore}";"${g.coefficient}";"${g.period}"`;
                }),
              ];
              downloadFile(`evo-notes-${todayIso}.csv`, `\uFEFF${rows.join('\n')}`, 'text/csv;charset=utf-8');
              notifyRunner('Notes exportées en CSV.');
            }}
            className="px-3.5 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download size={13} /> Notes (.csv)
          </button>
          <button
            type="button"
            onClick={() => {
              const md = notes.map((n) => `# ${n.title}\n\n${n.content}`).join('\n\n---\n\n');
              downloadFile(`evo-fiches-${todayIso}.md`, md, 'text/markdown;charset=utf-8');
              notifyRunner('Fiches exportées en Markdown.');
            }}
            className="px-3.5 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download size={13} /> Fiches (.md)
          </button>
          <span className="text-[var(--text-muted)] ml-auto tabular-nums">
            {backups.length} instantané(s) Cloud enregistré(s)
          </span>
        </div>
      );
    }

    if (key === 'weak_cards_quiz') {
      const pool = weakCards.length > 0 ? weakCards : flashcards;
      if (pool.length === 0) {
        return (
          <p className="text-xs text-[var(--text-muted)]">
            Créez des flashcards dans Fiches & Flashcards pour lancer votre quiz SM-2 ciblé ici.
          </p>
        );
      }
      const card = pool[quizIdx % pool.length];
      return (
        <div className="space-y-3 text-xs">
          <div className="flex items-center justify-between text-[var(--text-muted)]">
            <span>
              {weakCards.length > 0 ? `${weakCards.length} carte(s) fragile(s) ou due(s)` : `${flashcards.length} carte(s)`}
            </span>
            <span className="font-mono tabular-nums">
              {(quizIdx % pool.length) + 1} / {pool.length}
            </span>
          </div>
          <div className="p-4 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] space-y-3">
            <p className="text-sm font-medium text-[var(--text)] whitespace-pre-wrap">{card.front}</p>
            {quizFlipped && (
              <div className="pt-3 border-t border-[var(--border)]">
                <p className="text-[11px] font-semibold text-[var(--accent-ink)] mb-1">Réponse</p>
                <p className="text-xs text-[var(--text-secondary)] whitespace-pre-wrap">{card.back}</p>
              </div>
            )}
          </div>
          {!quizFlipped ? (
            <button
              type="button"
              onClick={() => setQuizFlipped(true)}
              className="px-4 py-2 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold cursor-pointer"
            >
              Afficher la réponse
            </button>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {([
                { g: 1 as const, label: '1 · À revoir' },
                { g: 2 as const, label: '2 · Difficile' },
                { g: 3 as const, label: '3 · Bien' },
                { g: 4 as const, label: '4 · Facile' },
              ]).map((btn) => (
                <button
                  key={btn.g}
                  type="button"
                  onClick={async () => {
                    await dbService.reviewFlashcard(profile, card, btn.g);
                    setQuizFlipped(false);
                    setQuizIdx((i) => i + 1);
                    notifyRunner('Score SM-2 mis à jour (+3 XP).');
                  }}
                  className="px-3 py-2 rounded border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--bg-hover)] text-[var(--text)] font-medium cursor-pointer"
                >
                  {btn.label}
                </button>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (key === 'notes_freshness') {
      const sortedNotes = [...notes].sort((a, b) => {
        const ra = ext.reviewedTodayNotes[a.id] || '';
        const rb = ext.reviewedTodayNotes[b.id] || '';
        return ra.localeCompare(rb) || a.updatedAt - b.updatedAt;
      });
      return sortedNotes.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">Aucune fiche de cours enregistrée.</p>
      ) : (
        <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-md bg-[var(--bg-elevated)] text-xs">
          {sortedNotes.slice(0, 6).map((n) => {
            const lastRead = ext.reviewedTodayNotes[n.id];
            const pinned = ext.pinnedNoteIds.includes(n.id);
            return (
              <div key={n.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium text-[var(--text)] truncate">{n.title}</p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {lastRead ? `Relue le ${lastRead}` : 'Jamais marquée comme relue'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      updateExt((prev) => ({
                        ...prev,
                        pinnedNoteIds: pinned
                          ? prev.pinnedNoteIds.filter((id) => id !== n.id)
                          : [n.id, ...prev.pinnedNoteIds],
                      }))
                    }
                    className={`px-2 py-1 rounded border text-[11px] cursor-pointer ${
                      pinned ? 'border-[var(--accent)] text-[var(--accent-ink)]' : 'border-[var(--border)] text-[var(--text-muted)]'
                    }`}
                  >
                    {pinned ? 'Épinglée' : 'Épingler'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateExt((prev) => ({
                        ...prev,
                        reviewedTodayNotes: { ...prev.reviewedTodayNotes, [n.id]: todayIso },
                      }))
                    }
                    className="px-2.5 py-1 rounded border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--bg-hover)] text-[11px] text-[var(--text)] cursor-pointer"
                  >
                    Relue aujourd’hui
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    if (key === 'key_points_viewer' || key === 'note_condensed') {
      const currentNote = notes.find((n) => n.id === selectedNoteId) || notes[0];
      if (!currentNote) {
        return <p className="text-xs text-[var(--text-muted)]">Créez une fiche de cours pour extraire ses points clés.</p>;
      }
      const points = extractKeyPoints(currentNote.content);
      return (
        <div className="space-y-3 text-xs">
          <select
            value={currentNote.id}
            onChange={(e) => setSelectedNoteId(e.target.value)}
            className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text)]"
          >
            {notes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.title}
              </option>
            ))}
          </select>

          {key === 'key_points_viewer' ? (
            <div className="p-3.5 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] space-y-1.5">
              <p className="font-semibold text-[var(--text)]">Points clés extraits ({points.length})</p>
              <ul className="list-disc pl-4 space-y-1 text-[var(--text-secondary)]">
                {points.map((pt, idx) => (
                  <li key={idx}>{pt}</li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-secondary)]">Mémo condensé express associé à la fiche :</span>
                <button
                  type="button"
                  onClick={() => setCondensedDraft(points.join('\n'))}
                  className="text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Pré-remplir depuis les points clés
                </button>
              </div>
              <textarea
                rows={4}
                value={condensedDraft}
                onChange={(e) => setCondensedDraft(e.target.value)}
                placeholder="Résumez ici l’essentiel en 5 lignes pour la veille d’examen..."
                className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text)]"
              />
              <button
                type="button"
                onClick={() => {
                  updateExt((prev) => ({
                    ...prev,
                    noteCondensedVersions: {
                      ...prev.noteCondensedVersions,
                      [currentNote.id]: condensedDraft,
                    },
                  }));
                  notifyRunner('Version condensée enregistrée.');
                }}
                className="px-3.5 py-1.5 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold cursor-pointer"
              >
                Enregistrer la version condensée
              </button>
            </div>
          )}
        </div>
      );
    }

    if (key === 'scratchpad_editor') {
      return (
        <div className="space-y-2 text-xs">
          <textarea
            rows={4}
            value={ext.scratchpadText}
            onChange={(e) => updateExt((prev) => ({ ...prev, scratchpadText: e.target.value }))}
            placeholder="Brouillon synchronisé avec le Tableau de bord..."
            className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text)]"
          />
          <p className="text-[11px] text-[var(--text-muted)]">
            Sauvegarde automatique instantanée · partagé avec le bloc Brouillon rapide de l’accueil.
          </p>
        </div>
      );
    }

    if (key === 'formulas_quick') {
      return (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              type="text"
              value={fSubject}
              onChange={(e) => setFSubject(e.target.value)}
              placeholder="Matière"
              className="sm:col-span-3 px-2.5 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text)]"
            />
            <input
              type="text"
              value={fTitle}
              onChange={(e) => setFTitle(e.target.value)}
              placeholder="Théorème / Nom"
              className="sm:col-span-4 px-2.5 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text)]"
            />
            <input
              type="text"
              value={fExpr}
              onChange={(e) => setFExpr(e.target.value)}
              placeholder="Formule (ex. E = mc²)"
              className="sm:col-span-3 px-2.5 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] font-mono text-[var(--text)]"
            />
            <button
              type="button"
              onClick={() => {
                if (!fTitle.trim() || !fExpr.trim()) return;
                updateExt((prev) => ({
                  ...prev,
                  formulas: [
                    {
                      id: `frm_${Date.now()}`,
                      subjectName: fSubject.trim() || 'Sciences',
                      chapter: '',
                      title: fTitle.trim(),
                      expression: fExpr.trim(),
                      proofOrNote: '',
                      knownByHeart: false,
                      createdAt: Date.now(),
                    },
                    ...prev.formulas,
                  ],
                }));
                setFTitle('');
                setFExpr('');
              }}
              className="sm:col-span-2 px-3 py-2 rounded-md bg-[var(--accent)] text-white font-semibold cursor-pointer"
            >
              Ajouter
            </button>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[var(--text-muted)]">{ext.formulas.length} formule(s)</span>
            <button
              type="button"
              onClick={() => setHideFormulaExpr((v) => !v)}
              className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline cursor-pointer"
            >
              {hideFormulaExpr ? <Eye size={12} /> : <EyeOff size={12} />}
              {hideFormulaExpr ? 'Afficher formules' : 'Masquer pour tester'}
            </button>
          </div>
          {ext.formulas.slice(0, 5).map((f) => (
            <div key={f.id} className="px-3 py-2 rounded border border-[var(--border)] bg-[var(--bg-elevated)] flex items-center justify-between">
              <span className="font-medium text-[var(--text)]">{f.title}</span>
              <span className="font-mono text-[var(--accent-ink)]">
                {hideFormulaExpr ? '••••••' : f.expression}
              </span>
            </div>
          ))}
        </div>
      );
    }

    if (key === 'vocab_quick') {
      return (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              type="text"
              value={vLang}
              onChange={(e) => setVLang(e.target.value)}
              placeholder="Langue"
              className="sm:col-span-3 px-2.5 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text)]"
            />
            <input
              type="text"
              value={vWord}
              onChange={(e) => setVWord(e.target.value)}
              placeholder="Mot / Expression"
              className="sm:col-span-4 px-2.5 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text)]"
            />
            <input
              type="text"
              value={vTrans}
              onChange={(e) => setVTrans(e.target.value)}
              placeholder="Traduction"
              className="sm:col-span-3 px-2.5 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text)]"
            />
            <button
              type="button"
              onClick={() => {
                if (!vWord.trim() || !vTrans.trim()) return;
                updateExt((prev) => ({
                  ...prev,
                  vocabItems: [
                    {
                      id: `voc_${Date.now()}`,
                      language: vLang.trim() || 'Langue',
                      theme: '',
                      word: vWord.trim(),
                      translation: vTrans.trim(),
                      example: '',
                      difficult: false,
                      createdAt: Date.now(),
                    },
                    ...prev.vocabItems,
                  ],
                }));
                setVWord('');
                setVTrans('');
              }}
              className="sm:col-span-2 px-3 py-2 rounded-md bg-[var(--accent)] text-white font-semibold cursor-pointer"
            >
              Ajouter
            </button>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[var(--text-muted)]">{ext.vocabItems.length} terme(s)</span>
            <button
              type="button"
              onClick={() => setHideVocabTrans((v) => !v)}
              className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline cursor-pointer"
            >
              {hideVocabTrans ? 'Révéler traductions' : 'Masquer traductions'}
            </button>
          </div>
          {ext.vocabItems.slice(0, 5).map((v) => (
            <div key={v.id} className="px-3 py-2 rounded border border-[var(--border)] bg-[var(--bg-elevated)] flex items-center justify-between">
              <span className="font-medium text-[var(--text)]">{v.word}</span>
              <span className="text-[var(--text-secondary)]">{hideVocabTrans ? '••••••' : v.translation}</span>
            </div>
          ))}
        </div>
      );
    }

    if (key === 'ai_quick_preview') {
      return (
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="space-y-1">
            <p className="font-medium text-[var(--text)]">
              Statut clé API :{' '}
              <span className="text-[var(--accent-ink)]">
                {aiStatus?.activeSource === 'user'
                  ? `Clé personnelle active (${getProviderLabel(aiStatus.detectedProvider)})`
                  : aiStatus?.activeSource === 'server'
                  ? 'Clé serveur configurée'
                  : 'Aucune clé saisie (optionnel — vous pouvez coller Gemini, OpenAI, Claude, Mistral, Groq ou OpenRouter)'}
              </span>
            </p>
            <p className="text-[var(--text-muted)]">
              Utilisée uniquement à la demande pour le Planning IA, l’Assistant cours et le studio Cours → Flashcards.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text)] cursor-pointer"
            >
              Configurer ma clé
            </button>
            <button
              type="button"
              onClick={() => onNavigate('flashcards')}
              className="px-3.5 py-1.5 rounded-md bg-[var(--accent)] text-white font-semibold cursor-pointer"
            >
              Studio Cours → Flashcards
            </button>
          </div>
        </div>
      );
    }

    if (key === 'audio_hub') {
      return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs">
            <div className="min-w-0">
              <p className="font-semibold text-[var(--text)] truncate">
                {music.currentTrack ? music.currentTrack.title : 'Aucune piste sélectionnée'}
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                {music.currentTrack ? music.currentTrack.artist : `${music.tracks.length} piste(s) locale(s)`}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={music.prevTrack} className="p-1.5 rounded border border-[var(--border)] cursor-pointer" aria-label="Piste précédente">
                <SkipBack size={13} />
              </button>
              <button
                type="button"
                onClick={music.togglePlay}
                disabled={music.tracks.length === 0}
                className="px-3 py-1.5 rounded bg-[var(--accent)] text-white disabled:opacity-45 inline-flex items-center gap-1 cursor-pointer"
              >
                {music.isPlaying ? <Pause size={13} /> : <Play size={13} />}
                {music.isPlaying ? 'Pause' : 'Lire'}
              </button>
              <button type="button" onClick={music.nextTrack} className="p-1.5 rounded border border-[var(--border)] cursor-pointer" aria-label="Piste suivante">
                <SkipForward size={13} />
              </button>
              <button
                type="button"
                onClick={music.toggleShuffle}
                className={`p-1.5 rounded border cursor-pointer ${music.shuffle ? 'border-[var(--accent)] text-[var(--accent-ink)]' : 'border-[var(--border)]'}`}
                title="Mode aléatoire"
              >
                <Shuffle size={13} />
              </button>
              <button
                type="button"
                onClick={music.cycleRepeatMode}
                className={`p-1.5 rounded border cursor-pointer ${music.repeatMode !== 'off' ? 'border-[var(--accent)] text-[var(--accent-ink)]' : 'border-[var(--border)]'}`}
                title={`Boucle : ${music.repeatMode}`}
              >
                <Repeat size={13} />
              </button>
              <button type="button" onClick={music.toggleMute} className="p-1.5 rounded border border-[var(--border)] cursor-pointer" title="Muet">
                {music.isMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
              </button>
            </div>
          </div>
          <MusicPlayerPanel />
        </div>
      );
    }

    if (key === 'ambient_guide') {
      return (
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {([
              { id: 'none', label: 'Silence' },
              { id: 'rain', label: 'Pluie calme' },
              { id: 'wind', label: 'Vent doux' },
              { id: 'whitenoise', label: 'Bruit blanc' },
              { id: 'cafe', label: 'Café neutre' },
              { id: 'neutral_40hz', label: '40 Hz' },
            ] as const).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setAmbientKind(s.id);
                  focusAudioEngine.start(s.id, ambientVol);
                }}
                className={`px-3 py-1.5 rounded-full border cursor-pointer ${
                  ambientKind === s.id
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)] font-medium'
                    : 'border-[var(--border)] text-[var(--text-muted)]'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={ambientVol}
            onChange={(e) => {
              const v = Number(e.target.value);
              setAmbientVol(v);
              focusAudioEngine.setVolume(v);
            }}
            aria-label="Volume ambiance"
            className="w-full h-1.5 accent-[var(--accent)] cursor-pointer"
          />
          <SpotifyFocusBlock isDark={false} />
        </div>
      );
    }

    if (key === 'weekly_digest') {
      const now = Date.now();
      const weekMs = 7 * 24 * 60 * 60 * 1000;
      const curMins = sessions.filter((s) => s.startedAt >= now - weekMs).reduce((a, s) => a + s.durationMinutes, 0);
      const prevMins = sessions
        .filter((s) => s.startedAt >= now - 2 * weekMs && s.startedAt < now - weekMs)
        .reduce((a, s) => a + s.durationMinutes, 0);
      const due = flashcards.filter((c) => c.nextReviewAt <= now).length;
      const dayBuckets = [0, 0, 0, 0, 0, 0, 0];
      sessions.filter((s) => s.startedAt >= now - weekMs).forEach((s) => {
        const d = (new Date(s.startedAt).getDay() + 6) % 7;
        dayBuckets[d] += s.durationMinutes;
      });
      const bestIdx = dayBuckets.indexOf(Math.max(...dayBuckets));
      return (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 rounded border border-[var(--border)] bg-[var(--bg-elevated)]">
              <p className="text-[var(--text-muted)]">Volume 7 derniers jours</p>
              <p className="font-mono tabular-nums text-base font-bold text-[var(--text)] mt-1">
                {(curMins / 60).toFixed(1)} h <span className="text-[11px] font-normal text-[var(--text-muted)]">(vs {(prevMins / 60).toFixed(1)} h)</span>
              </p>
            </div>
            <div className="p-3 rounded border border-[var(--border)] bg-[var(--bg-elevated)]">
              <p className="text-[var(--text-muted)]">Meilleur jour productif</p>
              <p className="text-base font-bold text-[var(--text)] mt-1">
                {dayBuckets[bestIdx] > 0 ? WEEKDAYS_FR[bestIdx] : 'À établir'}
              </p>
            </div>
            <div className="p-3 rounded border border-[var(--border)] bg-[var(--bg-elevated)]">
              <p className="text-[var(--text-muted)]">Équilibre SRS</p>
              <p className="font-mono tabular-nums text-base font-bold text-[var(--text)] mt-1">
                {due} carte(s) due(s)
              </p>
            </div>
          </div>
          <p className="text-[var(--text-secondary)]">
            Synthèse : vous totalisez <strong className="tabular-nums">{(curMins / 60).toFixed(1)} h</strong> de Focus sur 7 jours avec une série active de <strong className="tabular-nums">{profile.streak} j</strong>.
          </p>
        </div>
      );
    }

    if (key === 'neglected_subjects') {
      const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
      const alerts = subjects.map((sub) => {
        const mins = sessions.filter((s) => s.subjectId === sub.id && s.startedAt >= weekAgo).reduce((a, s) => a + s.durationMinutes, 0);
        const subGrades = grades.filter((g) => g.subjectId === sub.id && !exemptSet.has(g.id));
        const avg = subGrades.length > 0 ? subGrades.reduce((a, g) => a + (g.score / Math.max(1, g.maxScore)) * 20, 0) / subGrades.length : null;
        return { sub, mins, avg };
      });
      return alerts.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">Ajoutez vos matières pour activer la détection des déséquilibres.</p>
      ) : (
        <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-md bg-[var(--bg-elevated)] text-xs">
          {alerts.map((a) => (
            <div key={a.sub.id} className="px-3.5 py-2.5 flex items-center justify-between">
              <span className="font-medium text-[var(--text)]">
                {a.sub.name} <span className="text-[var(--text-muted)]">(Coeff. {a.sub.coefficient})</span>
              </span>
              <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                {(a.mins / 60).toFixed(1)}h / {a.sub.weeklyGoalHours}h · Moy. {a.avg !== null ? `${a.avg.toFixed(1)}/20` : '—'}
              </span>
            </div>
          ))}
        </div>
      );
    }

    if (key === 'xp_summary') {
      const level = Math.floor(profile.xp / 250) + 1;
      const inLevel = profile.xp % 250;
      return (
        <div className="space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[var(--text)]">
              Niveau {level} · <span className="font-mono tabular-nums">{profile.xp} XP</span>
            </span>
            <span className="font-mono tabular-nums text-[var(--text-muted)]">
              Série : {profile.streak} j · {inLevel} / 250 XP
            </span>
          </div>
          <div className="h-2 rounded-full bg-[var(--surface-muted)] overflow-hidden">
            <div className="h-full bg-[var(--accent)]" style={{ width: `${Math.round((inLevel / 250) * 100)}%` }} />
          </div>
        </div>
      );
    }

    if (key === 'storage_inspector') {
      const keys = Object.keys(localStorage).filter((k) => k.startsWith('evo'));
      const totalBytes = keys.reduce((acc, k) => acc + (localStorage.getItem(k)?.length || 0) * 2, 0);
      return (
        <div className="space-y-2 text-xs">
          <p className="text-[var(--text-secondary)]">
            Statut réseau :{' '}
            <strong className="text-[var(--text)]">
              {typeof navigator !== 'undefined' && navigator.onLine ? 'En ligne (synchronisé)' : 'Hors-ligne (mode local actif)'}
            </strong>{' '}
            · {keys.length} clé(s) locales (~{(totalBytes / 1024).toFixed(1)} Ko)
          </p>
          <div className="flex flex-wrap gap-1.5">
            {keys.map((k) => (
              <span key={k} className="px-2 py-0.5 rounded border border-[var(--border)] bg-[var(--bg-elevated)] font-mono text-[11px] text-[var(--text-muted)]">
                {k}
              </span>
            ))}
          </div>
        </div>
      );
    }

    if (key === 'shortcuts_guide') {
      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          {[
            ['Ctrl / Cmd + K', 'Ouvrir la palette rapide et chercher dans les 100 features'],
            ['Espace / Entrée', 'Retourner la flashcard en cours de révision'],
            ['Touches 1 à 4', 'Noter une flashcard SM-2 (À revoir → Facile)'],
            ['Échap', 'Fermer les modales et la palette de commandes'],
          ].map(([k, d]) => (
            <div key={k} className="p-3 rounded border border-[var(--border)] bg-[var(--bg-elevated)] flex items-center justify-between gap-2">
              <span className="text-[var(--text-secondary)]">{d}</span>
              <span className="font-mono text-[11px] px-2 py-0.5 rounded border border-[var(--border)] bg-[var(--surface)] shrink-0">
                {k}
              </span>
            </div>
          ))}
        </div>
      );
    }

    if (key === 'favorites_manager') {
      return (
        <div className="space-y-3 text-xs">
          <p className="text-[var(--text-secondary)]">
            <strong className="text-[var(--text)] tabular-nums">{ext.favoriteFeatureIds.length}</strong> feature(s) épinglée(s) sur votre Tableau de bord ·{' '}
            <strong className="text-[var(--text)] tabular-nums">{recentFeatures.length}</strong> récemment ouverte(s).
          </p>
          <div className="flex flex-wrap gap-1.5">
            {ext.favoriteFeatureIds.map((fid) => {
              const item = getFeatureById(fid);
              if (!item) return null;
              return (
                <button
                  key={fid}
                  type="button"
                  onClick={() => toggleFavorite(fid)}
                  className="px-2.5 py-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-ink)] inline-flex items-center gap-1 cursor-pointer"
                >
                  #{item.number} {item.title.slice(0, 28)} <X size={11} />
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    if (key === 'legal_info') {
      return (
        <div className="space-y-2 text-xs text-[var(--text-secondary)] leading-relaxed">
          <p>
            <strong className="text-[var(--text)]">Protection & cloisonnement Firebase :</strong> chaque document Firestore (matières, notes, devoirs, fiches, flashcards, sessions, instantanés) est strictement isolé par votre UID vérifié ({profile.userId}).
          </p>
          <p>
            <strong className="text-[var(--text)]">Zéro revente & transparence :</strong> votre clé API IA et votre bibliothèque audio locale ne quittent jamais votre navigateur pour nos bases de données. Accès gratuit sans engagement.
          </p>
        </div>
      );
    }

    if (key === 'feedback_quick') {
      return (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (fbSub.trim().length < 3 || fbMsg.trim().length < 8) {
              notifyRunner('Objet (3+ car.) et message (8+ car.) requis.');
              return;
            }
            setFbLoading(true);
            try {
              await dbService.createFeedback(profile, {
                category: fbCat,
                subject: fbSub.trim(),
                message: fbMsg.trim(),
              });
              submitUserFeedback({
                category: fbCat,
                subject: fbSub.trim(),
                message: fbMsg.trim(),
              }).catch(() => {});
              setFbSub('');
              setFbMsg('');
              notifyRunner('Retour enregistré dans la base et transmis à l’administrateur.');
            } catch (err: any) {
              notifyRunner(err?.message || 'Erreur lors de l’envoi du retour.');
            } finally {
              setFbLoading(false);
            }
          }}
          className="space-y-2.5 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <select
              value={fbCat}
              onChange={(e) => setFbCat(e.target.value as FeedbackCategory)}
              className="sm:col-span-4 px-2.5 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text)]"
            >
              <option value="SUGGESTION">Suggestion</option>
              <option value="BUG">Signaler un bug</option>
              <option value="QUESTION">Question</option>
              <option value="OTHER">Autre</option>
            </select>
            <input
              type="text"
              value={fbSub}
              onChange={(e) => setFbSub(e.target.value)}
              placeholder="Objet du retour…"
              className="sm:col-span-8 px-2.5 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text)]"
            />
          </div>
          <textarea
            rows={2}
            value={fbMsg}
            onChange={(e) => setFbMsg(e.target.value)}
            placeholder="Décrivez votre idée, suggestion ou anomalie…"
            className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text)]"
          />
          <button
            type="submit"
            disabled={fbLoading}
            className="px-4 py-2 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {fbLoading ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
            Envoyer le retour
          </button>
        </form>
      );
    }

    if (key === 'billing_summary') {
      return (
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <p className="text-[var(--text-secondary)]">
            EVO STUDY est 100 % gratuit pour tous. Le soutien en MAD (CMI, RIB, Bon espèces) reste entièrement volontaire.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('billing')}
            className="px-3.5 py-1.5 rounded-md bg-[var(--accent)] text-white font-semibold cursor-pointer"
          >
            Ouvrir Soutien libre (MAD)
          </button>
        </div>
      );
    }

    if (key === 'admin_summary') {
      return (
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <p className="text-[var(--text-secondary)]">
            {profile.role === 'ADMIN'
              ? 'Console Administrateur active : validation des demandes, paiements MAD, retours utilisateurs et RBAC.'
              : 'Espace réservé au compte administrateur pour la gestion des retours et validations.'}
          </p>
          {profile.role === 'ADMIN' && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="px-3.5 py-1.5 rounded-md bg-[var(--accent)] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck size={13} /> Ouvrir Console Admin
            </button>
          )}
        </div>
      );
    }

    return null;
  };

  return (
    <div className="space-y-8">
      {/* Calm Editorial Header */}
      <header className="pb-5 border-b border-[var(--border)] flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text)]">
            Catalogue des 100 Features
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Parcourez, filtrez et utilisez immédiatement les 100 outils d’EVO STUDY — 100 % gratuit pour tous.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setOnlyFavorites((v) => !v)}
            className={`px-3 py-1.5 rounded-md border text-xs inline-flex items-center gap-1.5 cursor-pointer ${
              onlyFavorites
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)] font-medium'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text)]'
            }`}
          >
            <Star size={13} className={onlyFavorites ? 'fill-current' : ''} />
            Favoris ({ext.favoriteFeatureIds.length})
          </button>
        </div>
      </header>

      {/* Search + Category Filter Strip */}
      <section className="space-y-3">
        <div className="relative max-w-xl">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Chercher une feature par mot-clé, numéro ou catégorie (ex. Pomodoro, SM-2, mention, CSV)…"
            className="w-full pl-10 pr-8 py-2.5 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Effacer la recherche"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter('ALL')}
            className={`px-3 py-1.5 rounded-md border text-xs cursor-pointer transition-colors ${
              categoryFilter === 'ALL'
                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-ink)] font-medium'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text)]'
            }`}
          >
            Toutes ({categoryCounts.ALL})
          </button>
          {FEATURE_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(cat.id)}
              className={`px-3 py-1.5 rounded-md border text-xs cursor-pointer transition-colors ${
                categoryFilter === cat.id
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-ink)] font-medium'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text)]'
              }`}
            >
              {cat.shortLabel} ({categoryCounts[cat.id]})
            </button>
          ))}
        </div>

        {/* Recently used strip */}
        {recentFeatures.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] mr-1">
              <Clock size={11} /> Récemment utilisées :
            </span>
            {recentFeatures.slice(0, 5).map((rf) => (
              <button
                key={rf.id}
                type="button"
                onClick={() => openFeature(rf)}
                className={`px-2.5 py-0.5 rounded border text-[11px] cursor-pointer ${
                  selectedFeature.id === rf.id
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)] font-medium'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text)]'
                }`}
              >
                #{rf.number} · {rf.title.length > 32 ? `${rf.title.slice(0, 32)}…` : rf.title}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Active Interactive Tool Runner */}
      {selectedFeature && (
        <section
          ref={runnerPanelRef}
          className="p-6 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 pb-3 border-b border-[var(--border)]">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)] font-mono">
                <span className="px-2 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent-ink)] font-semibold">
                  #{selectedFeature.number}
                </span>
                <span>
                  {FEATURE_CATEGORIES.find((c) => c.id === selectedFeature.category)?.label}
                </span>
              </div>
              <h2 className="font-display text-base sm:text-lg font-semibold text-[var(--text)]">
                {selectedFeature.title}
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">{selectedFeature.summary}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => toggleFavorite(selectedFeature.id)}
                className={`px-3 py-1.5 rounded-md border text-xs inline-flex items-center gap-1.5 cursor-pointer ${
                  favoriteSet.has(selectedFeature.id)
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-ink)] font-medium'
                    : 'border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                }`}
              >
                <Star size={13} className={favoriteSet.has(selectedFeature.id) ? 'fill-current' : ''} />
                {favoriteSet.has(selectedFeature.id) ? 'Favori' : 'Épingler'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate(selectedFeature.targetView)}
                className="px-3.5 py-1.5 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {selectedFeature.actionLabel || 'Ouvrir dans le module'} <ArrowRight size={13} />
              </button>
            </div>
          </div>

          {runnerNotice && (
            <div className="px-3.5 py-2 rounded-md border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 size={14} /> {runnerNotice}
            </div>
          )}

          <div>{renderInteractiveRunner()}</div>
        </section>
      )}

      {/* Catalog Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span>
            <strong className="font-mono tabular-nums text-[var(--text)]">{filteredFeatures.length}</strong> feature(s) affichée(s)
          </span>
        </div>

        {filteredFeatures.length === 0 ? (
          <div className="p-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-center space-y-2">
            <p className="text-sm font-medium text-[var(--text)]">Aucune feature trouvée pour ce filtre.</p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setCategoryFilter('ALL');
                setOnlyFavorites(false);
              }}
              className="text-xs text-[var(--accent)] hover:underline cursor-pointer"
            >
              Réinitialiser les filtres
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredFeatures.map((item) => {
              const isSelected = selectedFeature?.id === item.id;
              const isFav = favoriteSet.has(item.id);
              const catMeta = FEATURE_CATEGORIES.find((c) => c.id === item.category);
              return (
                <article
                  key={item.id}
                  onClick={() => openFeature(item)}
                  className={`p-4 rounded-lg border transition-colors cursor-pointer flex flex-col justify-between space-y-3 ${
                    isSelected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)]'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono tabular-nums text-[11px] text-[var(--text-muted)]">
                        #{item.number} · {catMeta?.shortLabel}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFavorite(item.id);
                        }}
                        aria-label="Basculer favori"
                        className={`p-1 cursor-pointer ${
                          isFav ? 'text-[var(--accent-ink)]' : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                        }`}
                      >
                        <Star size={13} className={isFav ? 'fill-current' : ''} />
                      </button>
                    </div>
                    <h3 className="font-display text-sm font-semibold text-[var(--text)] leading-snug">
                      {item.title}
                    </h3>
                    <p className="text-xs text-[var(--text-muted)] leading-relaxed">{item.summary}</p>
                  </div>

                  <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between text-[11px]">
                    <span className="text-[var(--accent-ink)] font-medium inline-flex items-center gap-1">
                      Utiliser ici <Sparkles size={11} />
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onNavigate(item.targetView);
                      }}
                      className="text-[var(--text-secondary)] hover:text-[var(--text)] hover:underline cursor-pointer"
                    >
                      Module →
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
