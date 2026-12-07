import React, { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from 'recharts';
import { AlertTriangle, TrendingUp, TrendingDown } from 'lucide-react';
import { ActivityLog, Flashcard, GradeEntry, Profile, StudySession, StudyTask, Subject } from '../types';
import { mergeCustomization } from '../services/planFeatures';
import { useWorkspaceExtensions } from '../services/workspaceExtensions';

interface StatsViewProps {
  profile: Profile;
  subjects: Subject[];
  grades: GradeEntry[];
  flashcards: Flashcard[];
  sessions: StudySession[];
  tasks: StudyTask[];
  logs: ActivityLog[];
  onUpgradeBilling?: () => void;
  onRequestDemo?: () => void;
  onActivateCode?: () => void;
}

export const StatsView: React.FC<StatsViewProps> = ({
  profile,
  subjects,
  grades,
  flashcards,
  sessions,
  tasks,
  logs,
}) => {
  const { ext } = useWorkspaceExtensions(profile.userId);
  const custom = useMemo(() => mergeCustomization(profile.customization), [profile.customization]);

  const [subjectFilter, setSubjectFilter] = useState<string>('');
  const [granularity, setGranularity] = useState<'daily' | 'weekly'>('daily');
  const [heatmapMonths, setHeatmapMonths] = useState<3 | 6 | 12>(12);
  const [heatmapActivity, setHeatmapActivity] = useState<'all' | 'sessions' | 'tasks'>('all');
  const [compareWindow, setCompareWindow] = useState<7 | 30>(7);

  const activeSubjects = useMemo(
    () => subjects.filter((s) => !ext.archivedSubjectIds.includes(s.id)),
    [subjects, ext.archivedSubjectIds]
  );

  const validGrades = useMemo(
    () => grades.filter((g) => !ext.exemptGradeIds.includes(g.id)),
    [grades, ext.exemptGradeIds]
  );

  const filteredSessions = useMemo(() => {
    if (!subjectFilter) return sessions;
    return sessions.filter((s) => s.subjectId === subjectFilter);
  }, [sessions, subjectFilter]);

  const totalMinutes = useMemo(
    () => filteredSessions.reduce((acc, s) => acc + s.durationMinutes, 0),
    [filteredSessions]
  );

  const completedTasksCount = useMemo(
    () =>
      tasks.filter(
        (t) => t.status === 'DONE' && (!subjectFilter || t.subjectId === subjectFilter)
      ).length,
    [tasks, subjectFilter]
  );

  const filteredAverage = useMemo(() => {
    const relevantGrades = subjectFilter
      ? validGrades.filter((g) => g.subjectId === subjectFilter)
      : validGrades;
    if (relevantGrades.length === 0) return null;

    if (subjectFilter) {
      let sum = 0;
      let wTotal = 0;
      relevantGrades.forEach((g) => {
        const val20 = g.maxScore > 0 ? (g.score / g.maxScore) * 20 : 0;
        const w = g.coefficient || 1;
        sum += val20 * w;
        wTotal += w;
      });
      return wTotal > 0 ? sum / wTotal : null;
    }

    const subMap = new Map(subjects.map((s) => [s.id, s]));
    const bySub = new Map<string, { sum: number; wTotal: number }>();
    relevantGrades.forEach((g) => {
      const val20 = g.maxScore > 0 ? (g.score / g.maxScore) * 20 : 0;
      const w = g.coefficient || 1;
      const acc = bySub.get(g.subjectId) || { sum: 0, wTotal: 0 };
      acc.sum += val20 * w;
      acc.wTotal += w;
      bySub.set(g.subjectId, acc);
    });
    let gSum = 0;
    let gCoeff = 0;
    bySub.forEach((acc, subId) => {
      if (acc.wTotal <= 0) return;
      const c = subMap.get(subId)?.coefficient || 1;
      gSum += (acc.sum / acc.wTotal) * c;
      gCoeff += c;
    });
    return gCoeff > 0 ? gSum / gCoeff : null;
  }, [validGrades, subjects, subjectFilter]);

  const flashcardMasteryRate = useMemo(() => {
    if (flashcards.length === 0) return null;
    const mastered = flashcards.filter((c) => c.repetitions >= 3 && c.intervalDays >= 6).length;
    return Math.round((mastered / flashcards.length) * 100);
  }, [flashcards]);

  // Period comparison (7d vs previous 7d OR 30d vs previous 30d)
  const periodComparison = useMemo(() => {
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const curStart = now - compareWindow * dayMs;
    const prevStart = now - compareWindow * 2 * dayMs;

    const curSessions = filteredSessions.filter((s) => s.startedAt >= curStart);
    const prevSessions = filteredSessions.filter((s) => s.startedAt >= prevStart && s.startedAt < curStart);

    const curMins = curSessions.reduce((a, s) => a + s.durationMinutes, 0);
    const prevMins = prevSessions.reduce((a, s) => a + s.durationMinutes, 0);

    const curTasks = tasks.filter(
      (t) =>
        t.status === 'DONE' &&
        t.completedAt &&
        t.completedAt >= curStart &&
        (!subjectFilter || t.subjectId === subjectFilter)
    ).length;
    const prevTasks = tasks.filter(
      (t) =>
        t.status === 'DONE' &&
        t.completedAt &&
        t.completedAt >= prevStart &&
        t.completedAt < curStart &&
        (!subjectFilter || t.subjectId === subjectFilter)
    ).length;

    const deltaPct =
      prevMins > 0 ? Math.round(((curMins - prevMins) / prevMins) * 100) : curMins > 0 ? 100 : 0;

    return {
      curMins,
      prevMins,
      curSessionsCount: curSessions.length,
      prevSessionsCount: prevSessions.length,
      curTasks,
      prevTasks,
      deltaPct,
    };
  }, [filteredSessions, tasks, subjectFilter, compareWindow]);

  // Best weekday & least-studied subject + SRS vs Focus balance
  const studyInsights = useMemo(() => {
    const weekdayNames = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
    const weekdayTotals = [0, 0, 0, 0, 0, 0, 0];
    sessions.forEach((s) => {
      const wd = new Date(s.startedAt).getDay();
      weekdayTotals[wd] += s.durationMinutes;
    });
    let bestDayIdx = -1;
    let bestDayMins = 0;
    weekdayTotals.forEach((mins, idx) => {
      if (mins > bestDayMins) {
        bestDayMins = mins;
        bestDayIdx = idx;
      }
    });

    const subMinsMap = new Map<string, number>();
    activeSubjects.forEach((s) => subMinsMap.set(s.id, 0));
    sessions.forEach((s) => {
      if (s.subjectId && subMinsMap.has(s.subjectId)) {
        subMinsMap.set(s.subjectId, (subMinsMap.get(s.subjectId) || 0) + s.durationMinutes);
      }
    });

    let leastSubName: string | null = null;
    let leastSubMins = Infinity;
    let topSubName: string | null = null;
    let topSubMins = 0;
    activeSubjects.forEach((s) => {
      const m = subMinsMap.get(s.id) || 0;
      if (m < leastSubMins) {
        leastSubMins = m;
        leastSubName = s.name;
      }
      if (m > topSubMins) {
        topSubMins = m;
        topSubName = s.name;
      }
    });

    const dueCards = flashcards.filter((c) => c.nextReviewAt <= Date.now()).length;
    const activeCards = flashcards.length;
    const totalAllMins = sessions.reduce((a, s) => a + s.durationMinutes, 0);

    return {
      bestWeekday: bestDayIdx >= 0 ? weekdayNames[bestDayIdx] : null,
      bestDayMins,
      leastSubName,
      leastSubMins: leastSubMins === Infinity ? 0 : leastSubMins,
      topSubName,
      topSubMins,
      dueCards,
      activeCards,
      totalAllMins,
    };
  }, [sessions, activeSubjects, flashcards]);

  // Subject drop / under-threshold alerts
  const subjectAlerts = useMemo(() => {
    const alerts: Array<{ subjectId: string; name: string; message: string }> = [];
    const minPass = custom.gradingRules.enabled ? custom.gradingRules.minPassingScore : 10;

    activeSubjects.forEach((sub) => {
      const subGrades = validGrades
        .filter((g) => g.subjectId === sub.id)
        .sort((a, b) => (a.date || '').localeCompare(b.date || '') || a.createdAt - b.createdAt);
      if (subGrades.length === 0) return;

      let wSum = 0;
      let wTot = 0;
      subGrades.forEach((g) => {
        const v = g.maxScore > 0 ? (g.score / g.maxScore) * 20 : 0;
        const w = g.coefficient || 1;
        wSum += v * w;
        wTot += w;
      });
      const avg = wTot > 0 ? wSum / wTot : null;
      if (avg !== null && avg < sub.targetAverage) {
        const diff = (sub.targetAverage - avg).toFixed(1).replace('.', ',');
        alerts.push({
          subjectId: sub.id,
          name: sub.name,
          message:
            avg < minPass
              ? `Moyenne à ${avg.toFixed(1).replace('.', ',')}/20 (sous le seuil ${minPass}/20, objectif ${sub.targetAverage}/20).`
              : `Moyenne à ${avg.toFixed(1).replace('.', ',')}/20 (${diff} pt sous votre objectif de ${sub.targetAverage}/20).`,
        });
      } else if (subGrades.length >= 2) {
        const last = subGrades[subGrades.length - 1];
        const prev = subGrades[subGrades.length - 2];
        const last20 = last.maxScore > 0 ? (last.score / last.maxScore) * 20 : 0;
        const prev20 = prev.maxScore > 0 ? (prev.score / prev.maxScore) * 20 : 0;
        if (prev20 - last20 >= 2.5) {
          alerts.push({
            subjectId: sub.id,
            name: sub.name,
            message: `Baisse récente observée : ${prev20.toFixed(1).replace('.', ',')} → ${last20
              .toFixed(1)
              .replace('.', ',')}/20 sur « ${last.title} ».`,
          });
        }
      }
    });
    return alerts;
  }, [activeSubjects, validGrades, custom.gradingRules]);

  const chartData = useMemo<Array<{ key: string; label: string; minutes: number }>>(() => {
    if (granularity === 'daily') {
      const days: Array<{ key: string; label: string; minutes: number }> = [];
      for (let i = 13; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const key = d.toISOString().slice(0, 10);
        const label = d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
        days.push({ key, label, minutes: 0 });
      }
      const map = new Map(days.map((d) => [d.key, d]));
      filteredSessions.forEach((s) => {
        const key = new Date(s.startedAt).toISOString().slice(0, 10);
        const bucket = map.get(key);
        if (bucket) bucket.minutes += s.durationMinutes;
      });
      return days;
    }

    const weeks: Array<{ key: string; startMs: number; endMs: number; label: string; minutes: number }> = [];
    const now = new Date();
    const day = now.getDay();
    const diffToMonday = day === 0 ? 6 : day - 1;
    const currentMonday = new Date(now);
    currentMonday.setDate(now.getDate() - diffToMonday);
    currentMonday.setHours(0, 0, 0, 0);

    for (let w = 7; w >= 0; w--) {
      const start = new Date(currentMonday);
      start.setDate(currentMonday.getDate() - w * 7);
      const end = new Date(start);
      end.setDate(start.getDate() + 7);
      weeks.push({
        key: start.toISOString().slice(0, 10),
        startMs: start.getTime(),
        endMs: end.getTime(),
        label: `S${start.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })}`,
        minutes: 0,
      });
    }
    filteredSessions.forEach((s) => {
      const bucket = weeks.find((w) => s.startedAt >= w.startMs && s.startedAt < w.endMs);
      if (bucket) bucket.minutes += s.durationMinutes;
    });
    return weeks.map(({ key, label, minutes }) => ({ key, label, minutes }));
  }, [filteredSessions, granularity]);

  const subjectBreakdown = useMemo(() => {
    const totals = new Map<string, number>();
    sessions.forEach((s) => {
      const key = s.subjectId || '__general';
      totals.set(key, (totals.get(key) || 0) + s.durationMinutes);
    });
    const grandTotal = Array.from(totals.values()).reduce((a, b) => a + b, 0) || 1;
    const items = activeSubjects.map((sub) => {
      const mins = totals.get(sub.id) || 0;
      return {
        id: sub.id,
        name: sub.name,
        color: sub.color,
        minutes: mins,
        pct: Math.round((mins / grandTotal) * 100),
      };
    });
    const genMins = totals.get('__general') || 0;
    if (genMins > 0) {
      items.push({
        id: '__general',
        name: 'Travail général',
        color: '#64748B',
        minutes: genMins,
        pct: Math.round((genMins / grandTotal) * 100),
      });
    }
    return items.sort((a, b) => b.minutes - a.minutes);
  }, [sessions, activeSubjects]);

  const crossAnalyticsData = useMemo(() => {
    return activeSubjects
      .map((sub) => {
        const subGrades = validGrades.filter((g) => g.subjectId === sub.id);
        let wSum = 0;
        let wTotal = 0;
        subGrades.forEach((g) => {
          const v = g.maxScore > 0 ? (g.score / g.maxScore) * 20 : 0;
          const w = g.coefficient || 1;
          wSum += v * w;
          wTotal += w;
        });
        const avg20 = wTotal > 0 ? Number((wSum / wTotal).toFixed(2)) : null;
        const mins = sessions
          .filter((s) => s.subjectId === sub.id)
          .reduce((a, s) => a + s.durationMinutes, 0);
        const hours = Number((mins / 60).toFixed(1));
        return {
          name: sub.name.length > 14 ? `${sub.name.slice(0, 12)}…` : sub.name,
          fullName: sub.name,
          hours,
          average: avg20 ?? 0,
          hasGrades: avg20 !== null,
        };
      })
      .filter((row) => row.hours > 0 || row.hasGrades);
  }, [activeSubjects, validGrades, sessions]);

  const { heatmapWeeks, heatmapStats } = useMemo(() => {
    const activityByDay = new Map<string, number>();
    if (heatmapActivity === 'all' || heatmapActivity === 'sessions') {
      filteredSessions.forEach((s) => {
        const key = new Date(s.startedAt).toISOString().slice(0, 10);
        activityByDay.set(key, (activityByDay.get(key) || 0) + s.durationMinutes);
      });
    }
    if (heatmapActivity === 'all' || heatmapActivity === 'tasks') {
      tasks.forEach((t) => {
        if (t.completedAt && (!subjectFilter || t.subjectId === subjectFilter)) {
          const key = new Date(t.completedAt).toISOString().slice(0, 10);
          activityByDay.set(key, (activityByDay.get(key) || 0) + 15);
        }
      });
    }
    if (heatmapActivity === 'all') {
      logs.forEach((l) => {
        const key = new Date(l.createdAt).toISOString().slice(0, 10);
        if (!activityByDay.has(key)) activityByDay.set(key, 5);
      });
    }

    const weeksCount = heatmapMonths === 3 ? 13 : heatmapMonths === 6 ? 26 : 52;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const totalDays = weeksCount * 7;
    const start = new Date(today);
    start.setDate(today.getDate() - (totalDays - 1));

    const weeks: Array<Array<{ date: string; minutes: number }>> = [];
    let activeDays = 0;
    let bestDayMinutes = 0;
    let totalPeriodMinutes = 0;

    for (let w = 0; w < weeksCount; w++) {
      const col: Array<{ date: string; minutes: number }> = [];
      for (let d = 0; d < 7; d++) {
        const cur = new Date(start);
        cur.setDate(start.getDate() + w * 7 + d);
        const key = cur.toISOString().slice(0, 10);
        const mins = activityByDay.get(key) || 0;
        if (mins > 0) activeDays++;
        if (mins > bestDayMinutes) bestDayMinutes = mins;
        totalPeriodMinutes += mins;
        col.push({ date: key, minutes: mins });
      }
      weeks.push(col);
    }

    return {
      heatmapWeeks: weeks,
      heatmapStats: {
        activeDays,
        bestDayMinutes,
        avgDailyMinutes: Math.round(totalPeriodMinutes / totalDays),
      },
    };
  }, [filteredSessions, tasks, logs, subjectFilter, heatmapMonths, heatmapActivity]);

  const cellClass = (mins: number) => {
    if (mins === 0) return 'bg-[var(--surface-muted)]';
    if (mins < 30) return 'bg-[#F4D8CE] dark:bg-[#4A251B]';
    if (mins < 60) return 'bg-[#E5A48F] dark:bg-[#7A3825]';
    if (mins < 120) return 'bg-[#D97757] dark:bg-[#B55535]';
    return 'bg-[#C96442] dark:bg-[#D97757]';
  };

  // Weekly automatic natural-language summary
  const weeklySummaryText = useMemo(() => {
    const hours = (periodComparison.curMins / 60).toFixed(1).replace('.', ',');
    const parts: string[] = [
      `Sur les ${compareWindow} derniers jours, vous avez cumulé ${hours} h de travail réparties sur ${periodComparison.curSessionsCount} session(s) Focus et terminé ${periodComparison.curTasks} devoir(s).`,
    ];
    if (studyInsights.topSubName && studyInsights.topSubMins > 0) {
      parts.push(`Matière la plus travaillée : ${studyInsights.topSubName} (${studyInsights.topSubMins} min).`);
    }
    if (studyInsights.leastSubName && activeSubjects.length > 1) {
      parts.push(`Matière la moins couverte : ${studyInsights.leastSubName} (${studyInsights.leastSubMins} min).`);
    }
    if (studyInsights.dueCards > 0) {
      parts.push(`${studyInsights.dueCards} flashcard(s) sont prêtes pour consolidation.`);
    }
    return parts.join(' ');
  }, [periodComparison, compareWindow, studyInsights, activeSubjects.length]);

  return (
    <div className="space-y-8">
      {/* Editorial Header & Toolbar */}
      <header className="pb-5 border-b border-[var(--border)] flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text)]">
            Statistiques & Régularité
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Résultats scolaires, temps d’étude, devoirs terminés et maîtrise des flashcards
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)]"
          >
            <option value="">Toutes les matières</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <div className="inline-flex items-center p-0.5 rounded-md bg-[var(--surface-muted)]">
            <button
              type="button"
              onClick={() => setGranularity('daily')}
              className={`px-3 py-1 rounded text-xs cursor-pointer transition-colors ${
                granularity === 'daily'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text)] font-medium'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              14 jours
            </button>
            <button
              type="button"
              onClick={() => setGranularity('weekly')}
              className={`px-3 py-1 rounded text-xs cursor-pointer transition-colors ${
                granularity === 'weekly'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text)] font-medium'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              8 semaines
            </button>
          </div>
        </div>
      </header>

      {/* Unified 5-KPI Hairline Strip */}
      <section
        aria-label="Indicateurs de progression"
        className="rounded-lg border border-[var(--border)] bg-[var(--surface)] grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border)]"
      >
        <div className="px-5 py-4">
          <p className="text-xs text-[var(--text-muted)]">Moyenne {subjectFilter ? 'matière' : 'générale'}</p>
          <p className="mt-1.5 tabular-nums text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text)]">
            {filteredAverage !== null ? `${filteredAverage.toFixed(2).replace('.', ',')} / 20` : '—'}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-[var(--text-muted)]">Volume cumulé</p>
          <p className="mt-1.5 tabular-nums text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text)]">
            {(totalMinutes / 60).toFixed(1)} h
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-[var(--text-muted)]">Sessions Focus</p>
          <p className="mt-1.5 tabular-nums text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text)]">
            {filteredSessions.length}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-[var(--text-muted)]">Devoirs terminés</p>
          <p className="mt-1.5 tabular-nums text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text)]">
            {completedTasksCount}
          </p>
        </div>
        <div className="px-5 py-4 col-span-2 lg:col-span-1">
          <p className="text-xs text-[var(--text-muted)]">Maîtrise flashcards</p>
          <p className="mt-1.5 tabular-nums text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text)]">
            {flashcardMasteryRate !== null ? `${flashcardMasteryRate}%` : '—'}
          </p>
        </div>
      </section>

      {/* Weekly Summary + Period Comparison + Study Balance */}
      <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-[var(--text)]">
              Synthèse automatique & Comparaison de périodes
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed">{weeklySummaryText}</p>
          </div>
          <div className="inline-flex items-center p-0.5 rounded-md bg-[var(--surface-muted)] shrink-0">
            <button
              type="button"
              onClick={() => setCompareWindow(7)}
              className={`px-2.5 py-1 rounded text-xs cursor-pointer ${
                compareWindow === 7
                  ? 'bg-[var(--bg-elevated)] text-[var(--text)] font-medium'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              7 j vs 7 j préc.
            </button>
            <button
              type="button"
              onClick={() => setCompareWindow(30)}
              className={`px-2.5 py-1 rounded text-xs cursor-pointer ${
                compareWindow === 30
                  ? 'bg-[var(--bg-elevated)] text-[var(--text)] font-medium'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              30 j vs 30 j préc.
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)]">
            <p className="text-[var(--text-muted)]">Temps ({compareWindow} j)</p>
            <div className="mt-1 flex items-center justify-between">
              <span className="font-mono tabular-nums text-sm font-semibold text-[var(--text)]">
                {periodComparison.curMins} min
              </span>
              <span
                className={`inline-flex items-center gap-0.5 font-mono tabular-nums text-[11px] ${
                  periodComparison.deltaPct >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {periodComparison.deltaPct >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                {periodComparison.deltaPct >= 0 ? '+' : ''}
                {periodComparison.deltaPct}%
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums">
              Précédent : {periodComparison.prevMins} min · {periodComparison.curTasks} vs {periodComparison.prevTasks} devoir(s)
            </p>
          </div>

          <div className="p-3 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)]">
            <p className="text-[var(--text-muted)]">Meilleur jour de la semaine</p>
            <p className="mt-1 font-display text-sm font-semibold text-[var(--text)]">
              {studyInsights.bestWeekday || '—'}
            </p>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums">
              {studyInsights.bestDayMins > 0 ? `${studyInsights.bestDayMins} min cumulées` : 'Aucune session enregistrée'}
            </p>
          </div>

          <div className="p-3 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)]">
            <p className="text-[var(--text-muted)]">Matière à renforcer</p>
            <p className="mt-1 font-display text-sm font-semibold text-[var(--text)] truncate">
              {studyInsights.leastSubName || '—'}
            </p>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums">
              {studyInsights.leastSubName ? `${studyInsights.leastSubMins} min travaillées` : 'Ajoutez une matière'}
            </p>
          </div>

          <div className="p-3 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)]">
            <p className="text-[var(--text-muted)]">Équilibre SRS / Focus</p>
            <p className="mt-1 font-mono tabular-nums text-sm font-semibold text-[var(--text)]">
              {studyInsights.activeCards} cartes · {Math.round(studyInsights.totalAllMins / 60)} h Focus
            </p>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums">
              {studyInsights.dueCards} carte(s) à réviser aujourd’hui
            </p>
          </div>
        </div>

        {subjectAlerts.length > 0 && (
          <div className="p-3.5 rounded-md border border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20 space-y-1.5">
            <p className="text-xs font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
              <AlertTriangle size={14} /> Alertes par matière ({subjectAlerts.length})
            </p>
            <ul className="space-y-1 text-xs text-amber-900 dark:text-amber-200 list-disc pl-5">
              {subjectAlerts.map((al) => (
                <li key={al.subjectId}>
                  <span className="font-semibold">{al.name} :</span> {al.message}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 p-6 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-[var(--text)]">
              Temps d’étude ({granularity === 'daily' ? 'minutes par jour' : 'minutes par semaine'})
            </h3>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.6} vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: 'var(--accent-soft)' }}
                  contentStyle={{
                    borderRadius: '6px',
                    border: '1px solid var(--border)',
                    backgroundColor: 'var(--surface)',
                    color: 'var(--text)',
                    fontSize: '12px',
                  }}
                  formatter={(value: number) => [`${value} min`, 'Étude']}
                />
                <Bar dataKey="minutes" fill="#C96442" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-4 p-6 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
          <h3 className="font-display text-sm font-semibold text-[var(--text)]">Répartition par matière</h3>
          {subjectBreakdown.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-8 text-center">
              Complétez une première session Focus pour visualiser la répartition par matière.
            </p>
          ) : (
            <div className="space-y-3">
              {subjectBreakdown.map((item) => (
                <div key={item.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--text)] truncate pr-2">{item.name}</span>
                    <span className="font-mono tabular-nums text-[var(--text-muted)] shrink-0">
                      {item.minutes}m · {item.pct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[var(--surface-muted)] overflow-hidden">
                    <div className="h-full" style={{ width: `${item.pct}%`, backgroundColor: item.color }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Cross Analytics Time Spent vs Grades */}
      {(!ext.uiPrefs.hideEmptySections || crossAnalyticsData.length > 0) && (
        <section className="p-6 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-[var(--text)]">
                Analytique croisée · Volume d’étude vs Moyenne obtenue
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Comparez vos heures investies en Focus avec votre moyenne sur 20 par matière
              </p>
            </div>
          </div>
          {crossAnalyticsData.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-8 text-center">
              Ajoutez des notes et des sessions Focus pour afficher la corrélation par matière.
            </p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={crossAnalyticsData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.6} vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="left" domain={[0, 20]} tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '6px',
                      border: '1px solid var(--border)',
                      backgroundColor: 'var(--surface)',
                      color: 'var(--text)',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar yAxisId="left" dataKey="average" name="Moyenne (/20)" fill="#C96442" radius={[4, 4, 0, 0]} />
                  <Bar yAxisId="right" dataKey="hours" name="Heures Focus" fill="#0F766E" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      )}

      {/* Heatmap */}
      <section className="p-6 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-[var(--text)]">
              Heatmap d’activité sur {heatmapMonths} mois
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Intensité quotidienne basée sur vos sessions et tâches complétées
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={heatmapMonths}
              onChange={(e) => setHeatmapMonths(Number(e.target.value) as 3 | 6 | 12)}
              className="px-2.5 py-1.5 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
            >
              <option value={3}>3 mois</option>
              <option value={6}>6 mois</option>
              <option value={12}>12 mois</option>
            </select>
            <select
              value={heatmapActivity}
              onChange={(e) => setHeatmapActivity(e.target.value as 'all' | 'sessions' | 'tasks')}
              className="px-2.5 py-1.5 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
            >
              <option value="all">Toutes activités</option>
              <option value="sessions">Sessions Focus uniquement</option>
              <option value="tasks">Tâches complétées uniquement</option>
            </select>

            <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] pl-2">
              <span>Moins</span>
              <span className="w-3 h-3 rounded-sm bg-[var(--surface-muted)] inline-block" />
              <span className="w-3 h-3 rounded-sm bg-[#F4D8CE] dark:bg-[#4A251B] inline-block" />
              <span className="w-3 h-3 rounded-sm bg-[#E5A48F] dark:bg-[#7A3825] inline-block" />
              <span className="w-3 h-3 rounded-sm bg-[#D97757] dark:bg-[#B55535] inline-block" />
              <span className="w-3 h-3 rounded-sm bg-[#C96442] dark:bg-[#D97757] inline-block" />
              <span>Plus</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 text-xs font-mono tabular-nums">
          <div className="p-2.5 rounded border border-[var(--border)] bg-[var(--surface-muted)]">
            <span className="block text-[11px] font-sans text-[var(--text-muted)]">Jours actifs</span>
            <span className="font-bold text-[var(--text)]">{heatmapStats.activeDays} j</span>
          </div>
          <div className="p-2.5 rounded border border-[var(--border)] bg-[var(--surface-muted)]">
            <span className="block text-[11px] font-sans text-[var(--text-muted)]">Record journalier</span>
            <span className="font-bold text-[var(--text)]">{heatmapStats.bestDayMinutes} min</span>
          </div>
          <div className="p-2.5 rounded border border-[var(--border)] bg-[var(--surface-muted)]">
            <span className="block text-[11px] font-sans text-[var(--text-muted)]">Moyenne quotidienne</span>
            <span className="font-bold text-[var(--text)]">{heatmapStats.avgDailyMinutes} min/j</span>
          </div>
        </div>

        <div className="overflow-x-auto pb-2">
          <div className="inline-flex gap-1">
            {heatmapWeeks.map((week, wIdx) => (
              <div key={wIdx} className="flex flex-col gap-1">
                {week.map((day) => (
                  <div
                    key={day.date}
                    title={`${day.date} : ${day.minutes} min d'activité`}
                    className={`w-3 h-3 rounded-[2px] ${cellClass(day.minutes)}`}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};

