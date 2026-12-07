import React, { useMemo, useState } from 'react';
import {
  Cpu,
  Sparkles,
  CalendarPlus,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Clock,
  ArrowRightLeft,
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
import { isPremiumActive, mergeCustomization } from '../services/planFeatures';
import { PremiumBadge, PremiumGateCard } from './PremiumGate';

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

export const PlanningView: React.FC<PlanningViewProps> = ({
  profile,
  subjects,
  grades,
  tasks,
  flashcards,
  initialCatchUpOpen = false,
  onUpgradeBilling,
  onRequestDemo,
  onActivateCode,
}) => {
  const hasPremium = isPremiumActive(profile);
  const custom = useMemo(() => mergeCustomization(profile.customization), [profile.customization]);

  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [daysCount, setDaysCount] = useState(7);
  const [objectiveNote, setObjectiveNote] = useState('');

  const [algoResult, setAlgoResult] = useState<GeneratedScheduleResult | null>(null);
  const [aiResult, setAiResult] = useState<GeneratedScheduleResult | null>(null);
  const [mergedBlocks, setMergedBlocks] = useState<ScheduleBlock[]>([]);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});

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

  const syncMergedFrom = (blocks: ScheduleBlock[]) => {
    setMergedBlocks(blocks);
    const nextSel: Record<string, boolean> = {};
    blocks.forEach((b) => {
      nextSel[b.id] = true;
    });
    setSelectedIds(nextSel);
  };

  const handleGenerateAlgo = () => {
    setFeedback(null);
    const res = generateAlgorithmicSchedule({
      startDate,
      daysCount,
      dailyTargetsByWeekday: custom.dailyTargetsByWeekday,
      blockedWindows: custom.blockedWindows,
      subjects,
      grades,
      tasks,
      dueFlashcardsCount,
    });
    setAlgoResult(res);
    if (!aiResult) {
      syncMergedFrom(res.blocks);
    }
    setFeedback({
      type: 'ok',
      text: `Planning algorithmique généré (${res.blocks.length} créneaux · ${(res.totalMinutes / 60).toFixed(1)} h).`,
    });
  };

  const handleGenerateAi = async () => {
    setFeedback(null);
    setIsAiLoading(true);
    try {
      const res = await requestAiSchedule({
        startDate,
        daysCount,
        dailyTargetsByWeekday: custom.dailyTargetsByWeekday,
        blockedWindows: custom.blockedWindows,
        subjects,
        tasks,
        dueFlashcardsCount,
        objectiveNote,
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

  return (
    <div className="space-y-6">
      {/* Control Header */}
      <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-base font-bold text-[var(--text)]">
                Générateur de Planning — Algorithme & IA
              </h2>
              <PremiumBadge label="Algo & IA" />
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {tasks.filter((t) => t.status !== 'DONE').length} tâche(s) en attente · {dueFlashcardsCount} flashcard(s) à réviser ·{' '}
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
              onChange={(e) => setStartDate(e.target.value)}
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
          <div className="sm:col-span-7">
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Consigne pour l’IA (optionnel)
            </label>
            <input
              type="text"
              value={objectiveNote}
              onChange={(e) => setObjectiveNote(e.target.value)}
              placeholder="Ex: Priorité Maths pour le DS de jeudi, créneaux légers samedi matin…"
              className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
            />
          </div>
        </div>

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

      {/* Selected / Merged Schedule Review & One-Click Apply */}
      <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-[var(--text)]">
              Créneaux retenus ({mergedBlocks.filter((b) => selectedIds[b.id]).length} / {mergedBlocks.length})
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Ajustez la durée ou cochez les créneaux souhaités avant de les envoyer dans vos devoirs.
            </p>
          </div>

          <button
            type="button"
            disabled={isApplying || mergedBlocks.length === 0}
            onClick={handleApplyToTasks}
            className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-40 text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <CalendarPlus size={14} />
            {isApplying ? 'Application…' : 'Appliquer au planning (Tâches)'}
          </button>
        </div>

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
                          {b.date} · {b.startTime}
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
      </section>
    </div>
  );
};
