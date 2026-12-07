import React, { useMemo, useState } from 'react';
import {
  Cpu,
  Sparkles,
  CalendarPlus,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Clock,
  ArrowRightLeft,
  Download,
  Printer,
  CalendarDays,
  List,
} from 'lucide-react';
import {
  Flashcard,
  GeneratedScheduleResult,
  GradeEntry,
  Profile,
  ScheduleBlock,
  StudyTask,
  Subject,
} from '../types';
import { dbService } from '../services/database';
import {
  generateAlgorithmicSchedule,
  replanCatchUpSchedule,
  requestAiSchedule,
} from '../services/calendarSolver';
import { mergeCustomization } from '../services/planFeatures';
import { useWorkspaceExtensions } from '../services/workspaceExtensions';

interface PlanningViewProps {
  profile: Profile;
  subjects: Subject[];
  grades: GradeEntry[];
  tasks: StudyTask[];
  flashcards: Flashcard[];
  initialCatchUpOpen?: boolean;
  onUpgradeBilling: () => void;
  onRequestDemo: () => void;
  onActivateCode: () => void;
}

type PlanningDisplayMode = 'list' | 'day' | 'week' | 'month';

function parseTimeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr) || 0;
  const m = Number(mStr) || 0;
  return h * 60 + m;
}

function formatTimeDisplay(hhmm: string, format: '24h' | '12h'): string {
  if (format === '24h') return hhmm;
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr) || 0;
  const m = Number(mStr) || 0;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

function getMondayWeekdayIndex(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const jsDay = dt.getUTCDay();
  return jsDay === 0 ? 6 : jsDay - 1;
}

function addDaysIso(baseIso: string, offsetDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  return dt.toISOString().slice(0, 10);
}

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const PlanningView: React.FC<PlanningViewProps> = ({
  profile,
  subjects,
  grades,
  tasks,
  flashcards,
  initialCatchUpOpen = false,
}) => {
  const custom = useMemo(() => mergeCustomization(profile.customization), [profile.customization]);
  const { ext } = useWorkspaceExtensions(profile.userId);

  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [daysCount, setDaysCount] = useState(7);
  const [objectiveNote, setObjectiveNote] = useState('');
  const [focusSubjectId, setFocusSubjectId] = useState('');

  const [algoResult, setAlgoResult] = useState<GeneratedScheduleResult | null>(null);
  const [aiResult, setAiResult] = useState<GeneratedScheduleResult | null>(null);
  const [mergedBlocks, setMergedBlocks] = useState<ScheduleBlock[]>([]);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});

  const [displayMode, setDisplayMode] = useState<PlanningDisplayMode>('list');
  const [selectedDay, setSelectedDay] = useState(() => new Date().toISOString().slice(0, 10));

  const [isAiLoading, setIsAiLoading] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Catch-up rescheduler state (#8)
  const [showCatchUp, setShowCatchUp] = useState(initialCatchUpOpen);
  const [missedMinutes, setMissedMinutes] = useState(90);
  const [urgentSubjectId, setUrgentSubjectId] = useState('');

  const dueFlashcardsCount = useMemo(() => {
    const now = Date.now();
    return flashcards.filter((c) => c.nextReviewAt <= now).length;
  }, [flashcards]);

  const pendingTasks = useMemo(() => tasks.filter((t) => t.status !== 'DONE'), [tasks]);

  const syncMergedFrom = (blocks: ScheduleBlock[]) => {
    setMergedBlocks(blocks);
    const nextSel: Record<string, boolean> = {};
    blocks.forEach((b) => {
      nextSel[b.id] = true;
    });
    setSelectedIds(nextSel);
    if (blocks.length > 0) {
      setSelectedDay(blocks[0].date);
    }
  };

  const getScopedSubjectsAndTasks = () => {
    if (!focusSubjectId) {
      return { scopedSubjects: subjects, scopedTasks: tasks };
    }
    const chosen = subjects.filter((s) => s.id === focusSubjectId);
    const scopedTasks = tasks.filter((t) => t.subjectId === focusSubjectId || !t.subjectId);
    return {
      scopedSubjects: chosen.length > 0 ? chosen : subjects,
      scopedTasks,
    };
  };

  const handleGenerateAlgo = () => {
    setFeedback(null);
    const { scopedSubjects, scopedTasks } = getScopedSubjectsAndTasks();
    const res = generateAlgorithmicSchedule({
      startDate,
      daysCount,
      dailyTargetsByWeekday: custom.dailyTargetsByWeekday,
      blockedWindows: custom.blockedWindows,
      subjects: scopedSubjects,
      grades,
      tasks: scopedTasks,
      dueFlashcardsCount,
    });
    setAlgoResult(res);
    syncMergedFrom(res.blocks);
    const focusName = focusSubjectId ? subjects.find((s) => s.id === focusSubjectId)?.name : null;
    setFeedback({
      type: 'ok',
      text: `Planning algorithmique généré${focusName ? ` (focus ${focusName})` : ''} : ${res.blocks.length} créneaux · ${(
        res.totalMinutes / 60
      ).toFixed(1)} h.`,
    });
  };

  const handleRegenerateSingleDay = () => {
    setFeedback(null);
    const targetDate = selectedDay || startDate;
    const { scopedSubjects, scopedTasks } = getScopedSubjectsAndTasks();
    const res = generateAlgorithmicSchedule({
      startDate: targetDate,
      daysCount: 1,
      dailyTargetsByWeekday: custom.dailyTargetsByWeekday,
      blockedWindows: custom.blockedWindows,
      subjects: scopedSubjects,
      grades,
      tasks: scopedTasks,
      dueFlashcardsCount,
    });
    const suffix = Date.now().toString(36);
    const dayBlocks = res.blocks.map((b, i) => ({ ...b, id: `regen-${targetDate}-${suffix}-${i}` }));
    const kept = mergedBlocks.filter((b) => b.date !== targetDate);
    const next = [...kept, ...dayBlocks].sort(
      (a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime)
    );
    setMergedBlocks(next);
    setSelectedIds((prev) => {
      const copy = { ...prev };
      dayBlocks.forEach((b) => {
        copy[b.id] = true;
      });
      return copy;
    });
    setFeedback({
      type: 'ok',
      text: `Journée du ${targetDate} régénérée (${dayBlocks.length} créneau(x)).`,
    });
  };

  const handleGenerateAi = async () => {
    setFeedback(null);
    setIsAiLoading(true);
    try {
      const { scopedSubjects, scopedTasks } = getScopedSubjectsAndTasks();
      const focusName = focusSubjectId ? subjects.find((s) => s.id === focusSubjectId)?.name : null;
      const combinedNote = [focusName ? `Focus prioritaire sur la matière : ${focusName}.` : '', objectiveNote]
        .filter(Boolean)
        .join(' ');
      const res = await requestAiSchedule({
        startDate,
        daysCount,
        dailyTargetsByWeekday: custom.dailyTargetsByWeekday,
        blockedWindows: custom.blockedWindows,
        subjects: scopedSubjects,
        tasks: scopedTasks,
        dueFlashcardsCount,
        objectiveNote: combinedNote,
      });
      setAiResult(res);
      syncMergedFrom(res.blocks);
      await dbService.incrementAiQuota(profile.userId, profile.aiQuotaUsed || 0);
      setFeedback({
        type: 'ok',
        text: `Planning IA généré (${res.blocks.length} créneaux). Comparez ou ajustez ci-dessous.`,
      });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Erreur lors de la génération IA.' });
    } finally {
      setIsAiLoading(false);
    }
  };

  const handleCombineAlgoAndAi = () => {
    const combined: ScheduleBlock[] = [];
    if (algoResult) {
      combined.push(...algoResult.blocks.filter((_, idx) => idx % 2 === 0));
    }
    if (aiResult) {
      combined.push(...aiResult.blocks.filter((_, idx) => idx % 2 === 1));
    }
    combined.sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));
    syncMergedFrom(combined);
    setFeedback({ type: 'ok', text: `Fusion Algo + IA préparée (${combined.length} créneaux).` });
  };

  const handleApplyCatchUp = () => {
    const base =
      mergedBlocks.length > 0
        ? mergedBlocks
        : algoResult?.blocks || aiResult?.blocks || [];
    if (base.length === 0) {
      const fresh = generateAlgorithmicSchedule({
        startDate,
        daysCount,
        dailyTargetsByWeekday: custom.dailyTargetsByWeekday,
        blockedWindows: custom.blockedWindows,
        subjects,
        grades,
        tasks,
        dueFlashcardsCount,
      });
      const replanned = replanCatchUpSchedule({
        existingBlocks: fresh.blocks,
        missedMinutes,
        urgentSubjectId: urgentSubjectId || null,
        subjects,
        blockedWindows: custom.blockedWindows,
      });
      syncMergedFrom(replanned);
    } else {
      const replanned = replanCatchUpSchedule({
        existingBlocks: base,
        missedMinutes,
        urgentSubjectId: urgentSubjectId || null,
        subjects,
        blockedWindows: custom.blockedWindows,
      });
      syncMergedFrom(replanned);
    }
    setFeedback({
      type: 'ok',
      text: `Mode rattrapage appliqué : +${missedMinutes} min redistribuées sur les prochains jours.`,
    });
  };

  const handleApplyToTasks = async () => {
    const chosen = mergedBlocks.filter((b) => selectedIds[b.id]);
    if (chosen.length === 0) {
      setFeedback({ type: 'err', text: 'Sélectionnez au moins un créneau à appliquer.' });
      return;
    }
    setIsApplying(true);
    setFeedback(null);
    try {
      const count = await dbService.applyScheduleToTasks(profile.userId, chosen);
      setFeedback({
        type: 'ok',
        text: `${count} créneau(x) ajouté(s) à votre planning Devoirs & Matières.`,
      });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Erreur lors de l’application du planning.' });
    } finally {
      setIsApplying(false);
    }
  };

  const adjustBlockMinutes = (id: string, delta: number) => {
    setMergedBlocks((prev) =>
      prev.map((b) =>
        b.id === id
          ? { ...b, durationMinutes: Math.max(20, Math.min(120, b.durationMinutes + delta)) }
          : b
      )
    );
  };

  const handleExportTxt = () => {
    const active = mergedBlocks.filter((b) => selectedIds[b.id]);
    const lines = [
      `EVO STUDY — Planning d'étude (${startDate}, ${daysCount} jours)`,
      '='.repeat(56),
      '',
      ...active.map(
        (b) =>
          `${b.date} | ${formatTimeDisplay(b.startTime, ext.uiPrefs.timeFormat)} (${b.durationMinutes} min) | [${b.subjectName}] ${b.title} — ${b.rationale}`
      ),
    ];
    if (pendingTasks.length > 0) {
      lines.push('', 'Devoirs en attente :', ...pendingTasks.map((t) => `- ${t.dueDate || 'Sans date'} : ${t.title} (${t.estimatedMinutes} min)`));
    }
    triggerDownload(`evo-planning-${startDate}.txt`, lines.join('\n'), 'text/plain;charset=utf-8');
  };

  const handleExportJson = () => {
    const active = mergedBlocks.filter((b) => selectedIds[b.id]);
    triggerDownload(
      `evo-planning-${startDate}.json`,
      JSON.stringify({ generatedAt: Date.now(), startDate, daysCount, blocks: active }, null, 2),
      'application/json'
    );
  };

  // Detect overlaps, blocked-window conflicts, and daily overload warnings
  const scheduleWarnings = useMemo(() => {
    const warnings: string[] = [];
    const byDate = new Map<string, ScheduleBlock[]>();
    mergedBlocks
      .filter((b) => selectedIds[b.id] !== false)
      .forEach((b) => {
        const list = byDate.get(b.date) || [];
        list.push(b);
        byDate.set(b.date, list);
      });

    byDate.forEach((dayBlocks, date) => {
      const sorted = [...dayBlocks].sort((a, b) => a.startTime.localeCompare(b.startTime));
      const totalMins = sorted.reduce((acc, b) => acc + b.durationMinutes, 0);
      const weekdayIdx = getMondayWeekdayIndex(date);
      const targetHours = custom.dailyTargetsByWeekday[weekdayIdx] ?? 2.5;
      const targetMins = Math.round(targetHours * 60);

      if (totalMins > targetMins + 30) {
        warnings.push(
          `Surcharge le ${date} : ${(totalMins / 60).toFixed(1)} h planifiées pour un objectif de ${targetHours} h.`
        );
      }

      for (let i = 0; i < sorted.length; i++) {
        const cur = sorted[i];
        const curStart = parseTimeToMinutes(cur.startTime);
        const curEnd = curStart + cur.durationMinutes;

        // Blocked window overlap check
        const startH = curStart / 60;
        const endH = curEnd / 60;
        custom.blockedWindows.forEach((w) => {
          if (startH < w.endHour && endH > w.startHour) {
            warnings.push(
              `Conflit plage bloquée (« ${w.label} ») le ${date} sur le créneau ${cur.startTime} (${cur.title}).`
            );
          }
        });

        // Pairwise overlap check
        if (i + 1 < sorted.length) {
          const next = sorted[i + 1];
          const nextStart = parseTimeToMinutes(next.startTime);
          if (curEnd > nextStart) {
            warnings.push(
              `Chevauchement le ${date} : « ${cur.title} » (${cur.startTime}) empiète sur « ${next.title} » (${next.startTime}).`
            );
          }
        }
      }
    });

    return warnings.slice(0, 6);
  }, [mergedBlocks, selectedIds, custom.dailyTargetsByWeekday, custom.blockedWindows]);

  // Week & Month calendar helpers
  const weekDays = useMemo(() => {
    const base = selectedDay || startDate;
    const [y, m, d] = base.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    const jsDay = dt.getUTCDay();
    const diff = ext.uiPrefs.weekStartsOn === 'sunday' ? jsDay : jsDay === 0 ? 6 : jsDay - 1;
    const weekStartIso = addDaysIso(base, -diff);
    return Array.from({ length: 7 }, (_, i) => addDaysIso(weekStartIso, i));
  }, [selectedDay, startDate, ext.uiPrefs.weekStartsOn]);

  const monthCells = useMemo(() => {
    const ref = selectedDay || startDate;
    const [y, m] = ref.split('-').map(Number);
    const first = new Date(Date.UTC(y, m - 1, 1));
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const jsDay = first.getUTCDay();
    const leading = ext.uiPrefs.weekStartsOn === 'sunday' ? jsDay : jsDay === 0 ? 6 : jsDay - 1;
    const cells: Array<{ date: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < leading; i++) cells.push({ date: null, dayNum: null });
    for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
      const iso = `${y}-${String(m).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      cells.push({ date: iso, dayNum });
    }
    return { yearMonthLabel: first.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' }), cells };
  }, [selectedDay, startDate, ext.uiPrefs.weekStartsOn]);

  const weekdayHeaders =
    ext.uiPrefs.weekStartsOn === 'sunday'
      ? ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam']
      : ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

  return (
    <div className="space-y-6">
      {/* Control Header */}
      <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--text)]">
              Générateur de Planning — Algorithme & IA
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5 tabular-nums">
              {pendingTasks.length} tâche(s) en attente · {dueFlashcardsCount} flashcard(s) à réviser ·{' '}
              {custom.blockedWindows.length} plage(s) bloquée(s)
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowCatchUp((s) => !s)}
            className="px-3.5 py-2 rounded-md border border-[var(--border)] text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-muted)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw size={13} /> Mode rattrapage
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Date de départ
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setSelectedDay(e.target.value);
              }}
              className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono text-xs text-[var(--text)]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Horizon
            </label>
            <select
              value={daysCount}
              onChange={(e) => setDaysCount(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
            >
              <option value={3}>3 jours</option>
              <option value={5}>5 jours</option>
              <option value={7}>7 jours</option>
              <option value={14}>14 jours</option>
            </select>
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Focus 1 matière (optionnel)
            </label>
            <select
              value={focusSubjectId}
              onChange={(e) => setFocusSubjectId(e.target.value)}
              className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
            >
              <option value="">Toutes les matières</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-4">
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Consigne pour l’IA (optionnel)
            </label>
            <input
              type="text"
              value={objectiveNote}
              onChange={(e) => setObjectiveNote(e.target.value)}
              placeholder="Ex: Priorité Maths pour le DS de jeudi…"
              className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleGenerateAlgo}
              className="px-4 py-2 rounded-md text-xs font-semibold border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)] hover:opacity-90 inline-flex items-center gap-2 cursor-pointer"
            >
              <Cpu size={14} className="text-[var(--accent)]" />
              Générer par Algorithme (instantané)
            </button>

            <button
              type="button"
              onClick={handleGenerateAi}
              disabled={isAiLoading}
              className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-white inline-flex items-center gap-2 cursor-pointer"
            >
              <Sparkles size={14} />
              {isAiLoading ? 'Génération IA en cours…' : 'Générer par IA'}
            </button>

            {algoResult && aiResult && (
              <button
                type="button"
                onClick={handleCombineAlgoAndAi}
                className="px-3.5 py-2 rounded-md text-xs font-medium border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-ink)] hover:opacity-90 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowRightLeft size={14} /> Fusionner Algo + IA
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <input
              type="date"
              value={selectedDay}
              onChange={(e) => setSelectedDay(e.target.value)}
              aria-label="Jour à régénérer"
              className="px-2.5 py-1.5 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono text-xs text-[var(--text)]"
            />
            <button
              type="button"
              onClick={handleRegenerateSingleDay}
              className="px-3 py-1.5 rounded-md border border-[var(--border)] text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-muted)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw size={12} /> Régénérer ce jour
            </button>
          </div>
        </div>
      </section>

      {/* #8 Catch-Up Mode Drawer */}
      {showCatchUp && (
        <section className="p-5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/20 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-[var(--text)]">
              Mode rattrapage automatique (séance manquée ou contrôle déplacé)
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                Temps manqué à répartir (minutes)
              </label>
              <input
                type="number"
                min={30}
                max={360}
                step={15}
                value={missedMinutes}
                onChange={(e) => setMissedMinutes(Math.max(30, Number(e.target.value) || 60))}
                className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono text-xs text-[var(--text)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                Matière prioritaire (optionnel)
              </label>
              <select
                value={urgentSubjectId}
                onChange={(e) => setUrgentSubjectId(e.target.value)}
                className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
              >
                <option value="">Répartition équilibrée</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={handleApplyCatchUp}
              className="px-4 py-2 rounded-md text-xs font-semibold bg-amber-700 hover:bg-amber-800 text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RefreshCw size={13} /> Recalculer les créneaux
            </button>
          </div>
        </section>
      )}

      {feedback && (
        <div
          className={`p-3 rounded-md border text-xs flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200'
          }`}
        >
          {feedback.type === 'ok' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Overlap / Overload / Blocked Window Warnings */}
      {scheduleWarnings.length > 0 && (
        <section className="p-4 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
            <AlertTriangle size={14} /> Alertes de charge et conflits horaires ({scheduleWarnings.length})
          </div>
          <ul className="space-y-1 text-xs text-amber-900 dark:text-amber-200 pl-5 list-disc">
            {scheduleWarnings.map((w, idx) => (
              <li key={idx}>{w}</li>
            ))}
          </ul>
        </section>
      )}

      {/* #7 Side-by-side Algo vs AI Comparator */}
      {(algoResult || aiResult) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text)]">
                <Cpu size={14} className="text-[var(--accent)]" /> Proposition Algorithme
              </span>
              {algoResult && (
                <button
                  type="button"
                  onClick={() => syncMergedFrom(algoResult.blocks)}
                  className="text-xs font-medium text-[var(--accent-ink)] hover:underline cursor-pointer"
                >
                  Charger dans l’éditeur
                </button>
              )}
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              {algoResult
                ? `${algoResult.summary} (${algoResult.blocks.length} créneaux · ${(
                    algoResult.totalMinutes / 60
                  ).toFixed(1)} h)`
                : 'Non généré pour le moment.'}
            </p>
          </div>

          <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text)]">
                <Sparkles size={14} className="text-[var(--accent)]" /> Proposition IA (Gemini)
              </span>
              {aiResult && (
                <button
                  type="button"
                  onClick={() => syncMergedFrom(aiResult.blocks)}
                  className="text-xs font-medium text-[var(--accent-ink)] hover:underline cursor-pointer"
                >
                  Charger dans l’éditeur
                </button>
              )}
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              {aiResult
                ? `${aiResult.summary} (${aiResult.blocks.length} créneaux · ${(
                    aiResult.totalMinutes / 60
                  ).toFixed(1)} h)`
                : 'Cliquez sur « Générer par IA » pour comparer avec le solveur déterministe.'}
            </p>
          </div>
        </div>
      )}

      {/* Selected / Merged Schedule Review & Calendar Views */}
      <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-[var(--text)]">
              Créneaux & Calendrier ({mergedBlocks.filter((b) => selectedIds[b.id]).length} / {mergedBlocks.length})
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Basculez entre liste, jour, semaine ou mois et exportez votre emploi du temps
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center p-0.5 rounded-md bg-[var(--surface-muted)]">
              {([
                { id: 'list', label: 'Liste', icon: List },
                { id: 'day', label: 'Jour', icon: Clock },
                { id: 'week', label: 'Semaine', icon: CalendarDays },
                { id: 'month', label: 'Mois', icon: CalendarDays },
              ] as const).map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDisplayMode(tab.id)}
                    className={`px-2.5 py-1 rounded text-xs inline-flex items-center gap-1 cursor-pointer transition-colors ${
                      displayMode === tab.id
                        ? 'bg-[var(--bg-elevated)] text-[var(--text)] font-medium'
                        : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    <Icon size={12} /> {tab.label}
                  </button>
                );
              })}
            </div>

            {mergedBlocks.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleExportTxt}
                  className="px-2.5 py-1.5 rounded-md border border-[var(--border)] text-xs text-[var(--text)] hover:bg-[var(--surface-muted)] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download size={12} /> .txt
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="px-2.5 py-1.5 rounded-md border border-[var(--border)] text-xs text-[var(--text)] hover:bg-[var(--surface-muted)] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download size={12} /> JSON
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-2.5 py-1.5 rounded-md border border-[var(--border)] text-xs text-[var(--text)] hover:bg-[var(--surface-muted)] inline-flex items-center gap-1 cursor-pointer print:hidden"
                >
                  <Printer size={12} /> Imprimer
                </button>
              </>
            )}

            <button
              type="button"
              disabled={isApplying || mergedBlocks.length === 0}
              onClick={handleApplyToTasks}
              className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-40 text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CalendarPlus size={14} />
              {isApplying ? 'Application…' : 'Appliquer aux tâches'}
            </button>
          </div>
        </div>

        {displayMode === 'list' && (
          <>
            {mergedBlocks.length === 0 ? (
              <div className="p-10 text-center text-xs text-[var(--text-muted)]">
                Lancez le solveur algorithmique ou le générateur IA ci-dessus pour obtenir votre emploi du temps détaillé.
              </div>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {mergedBlocks.map((b) => {
                  const checked = Boolean(selectedIds[b.id]);
                  return (
                    <div key={b.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-3">
                      <label className="flex items-start gap-3 min-w-0 flex-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => setSelectedIds((p) => ({ ...p, [b.id]: !p[b.id] }))}
                          className="mt-1 accent-[var(--accent)]"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono tabular-nums text-xs font-semibold text-[var(--accent-ink)]">
                              {b.date} · {formatTimeDisplay(b.startTime, ext.uiPrefs.timeFormat)}
                            </span>
                            <span className="text-xs font-semibold text-[var(--text)]">
                              {b.title}
                            </span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--surface-muted)] text-[var(--text-muted)]">
                              {b.source} · {b.subjectName}
                            </span>
                          </div>
                          <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                            {b.rationale}
                          </p>
                        </div>
                      </label>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => adjustBlockMinutes(b.id, -15)}
                          className="px-2 py-1 rounded border border-[var(--border)] font-mono text-[11px] text-[var(--text)] hover:bg-[var(--surface-muted)] cursor-pointer"
                        >
                          -15m
                        </button>
                        <span className="font-mono tabular-nums text-xs px-2 inline-flex items-center gap-1 text-[var(--text)]">
                          <Clock size={12} className="text-[var(--text-muted)]" />
                          {b.durationMinutes} min
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustBlockMinutes(b.id, 15)}
                          className="px-2 py-1 rounded border border-[var(--border)] font-mono text-[11px] text-[var(--text)] hover:bg-[var(--surface-muted)] cursor-pointer"
                        >
                          +15m
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {displayMode === 'day' && (
          <div className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedDay(addDaysIso(selectedDay, -1))}
                  className="px-2.5 py-1 rounded border border-[var(--border)] text-xs text-[var(--text)] hover:bg-[var(--surface-muted)] cursor-pointer"
                >
                  ← Veille
                </button>
                <input
                  type="date"
                  value={selectedDay}
                  onChange={(e) => setSelectedDay(e.target.value)}
                  className="px-3 py-1 rounded border border-[var(--border)] bg-[var(--bg)] font-mono text-xs text-[var(--text)]"
                />
                <button
                  type="button"
                  onClick={() => setSelectedDay(addDaysIso(selectedDay, 1))}
                  className="px-2.5 py-1 rounded border border-[var(--border)] text-xs text-[var(--text)] hover:bg-[var(--surface-muted)] cursor-pointer"
                >
                  Lendemain →
                </button>
              </div>
              <span className="text-xs text-[var(--text-muted)] tabular-nums">
                Objectif du jour : {custom.dailyTargetsByWeekday[getMondayWeekdayIndex(selectedDay)] ?? 2.5} h
              </span>
            </div>

            {custom.blockedWindows.length > 0 && (
              <p className="text-[11px] text-[var(--text-muted)]">
                Plages bloquées :{' '}
                {custom.blockedWindows.map((w) => `${w.label} (${w.startHour}h–${w.endHour}h)`).join(' · ')}
              </p>
            )}

            {(() => {
              const dayBlocks = mergedBlocks.filter((b) => b.date === selectedDay);
              const dayTasks = pendingTasks.filter((t) => t.dueDate === selectedDay);
              if (dayBlocks.length === 0 && dayTasks.length === 0) {
                return (
                  <div className="p-8 text-center text-xs text-[var(--text-muted)] border border-dashed border-[var(--border)] rounded-md">
                    Aucun créneau ni devoir prévu le {selectedDay}. Utilisez « Régénérer ce jour » pour remplir la journée.
                  </div>
                );
              }
              return (
                <div className="space-y-2.5">
                  {dayBlocks.map((b) => (
                    <div
                      key={b.id}
                      className="p-3.5 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="font-mono tabular-nums text-xs font-semibold text-[var(--accent-ink)]">
                          {formatTimeDisplay(b.startTime, ext.uiPrefs.timeFormat)} · {b.durationMinutes} min · {b.subjectName}
                        </p>
                        <p className="text-xs font-medium text-[var(--text)] mt-0.5">{b.title}</p>
                        <p className="text-[11px] text-[var(--text-muted)]">{b.rationale}</p>
                      </div>
                    </div>
                  ))}
                  {dayTasks.map((t) => (
                    <div
                      key={t.id}
                      className="p-3 rounded-md border border-dashed border-[var(--border-strong)] bg-[var(--surface-muted)] flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-xs font-medium text-[var(--text)]">Échéance devoir : {t.title}</p>
                        <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                          Durée estimée : {t.estimatedMinutes} min
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        )}

        {displayMode === 'week' && (
          <div className="p-5 overflow-x-auto">
            <div className="grid grid-cols-7 gap-2.5 min-w-[780px]">
              {weekDays.map((iso) => {
                const dayBlocks = mergedBlocks.filter((b) => b.date === iso && selectedIds[b.id] !== false);
                const dayTasks = pendingTasks.filter((t) => t.dueDate === iso);
                const mins = dayBlocks.reduce((acc, b) => acc + b.durationMinutes, 0);
                const targetH = custom.dailyTargetsByWeekday[getMondayWeekdayIndex(iso)] ?? 2.5;
                const label = new Date(iso + 'T00:00:00Z').toLocaleDateString('fr-FR', {
                  weekday: 'short',
                  day: '2-digit',
                  month: '2-digit',
                  timeZone: 'UTC',
                });
                return (
                  <div
                    key={iso}
                    className={`p-2.5 rounded-md border space-y-2 ${
                      iso === selectedDay
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border)] bg-[var(--bg-elevated)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDay(iso);
                        setDisplayMode('day');
                      }}
                      className="w-full text-left border-b border-[var(--border)] pb-1.5 cursor-pointer"
                    >
                      <span className="block text-xs font-semibold text-[var(--text)] capitalize">{label}</span>
                      <span className="block font-mono tabular-nums text-[10px] text-[var(--text-muted)]">
                        {(mins / 60).toFixed(1)}h / {targetH}h
                      </span>
                    </button>
                    <div className="space-y-1.5">
                      {dayBlocks.map((b) => (
                        <div key={b.id} className="p-1.5 rounded border border-[var(--border)] bg-[var(--surface)] text-[11px]">
                          <p className="font-mono tabular-nums text-[10px] text-[var(--accent-ink)]">
                            {formatTimeDisplay(b.startTime, ext.uiPrefs.timeFormat)} · {b.durationMinutes}m
                          </p>
                          <p className="font-medium text-[var(--text)] truncate">{b.title}</p>
                        </div>
                      ))}
                      {dayTasks.map((t) => (
                        <div key={t.id} className="p-1.5 rounded border border-dashed border-[var(--border-strong)] text-[11px] text-[var(--text-muted)] truncate">
                          • {t.title}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {displayMode === 'month' && (
          <div className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-display text-sm font-semibold text-[var(--text)] capitalize">
                {monthCells.yearMonthLabel}
              </h4>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedDay(addDaysIso(selectedDay, -30))}
                  className="px-2.5 py-1 rounded border border-[var(--border)] text-xs text-[var(--text)] hover:bg-[var(--surface-muted)] cursor-pointer"
                >
                  ← Mois préc.
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDay(addDaysIso(selectedDay, 30))}
                  className="px-2.5 py-1 rounded border border-[var(--border)] text-xs text-[var(--text)] hover:bg-[var(--surface-muted)] cursor-pointer"
                >
                  Mois suiv. →
                </button>
              </div>
            </div>
            <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-medium text-[var(--text-muted)]">
              {weekdayHeaders.map((h) => (
                <div key={h} className="py-1">
                  {h}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {monthCells.cells.map((cell, idx) => {
                if (!cell.date) {
                  return <div key={`empty-${idx}`} className="h-20 rounded bg-[var(--surface-muted)] opacity-40" />;
                }
                const dayBlocks = mergedBlocks.filter((b) => b.date === cell.date);
                const dayTasks = pendingTasks.filter((t) => t.dueDate === cell.date);
                const mins = dayBlocks.reduce((acc, b) => acc + b.durationMinutes, 0);
                return (
                  <button
                    key={cell.date}
                    type="button"
                    onClick={() => {
                      setSelectedDay(cell.date!);
                      setDisplayMode('day');
                    }}
                    className={`h-20 p-2 rounded border text-left flex flex-col justify-between transition-colors cursor-pointer ${
                      cell.date === selectedDay
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--surface-muted)]'
                    }`}
                  >
                    <span className="font-mono tabular-nums text-xs font-semibold text-[var(--text)]">
                      {cell.dayNum}
                    </span>
                    <div className="space-y-0.5 text-[10px] tabular-nums">
                      {dayBlocks.length > 0 && (
                        <p className="text-[var(--accent-ink)] font-medium truncate">
                          {dayBlocks.length} créneau(x) · {mins}m
                        </p>
                      )}
                      {dayTasks.length > 0 && (
                        <p className="text-[var(--text-muted)] truncate">
                          {dayTasks.length} échéance(s)
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};

