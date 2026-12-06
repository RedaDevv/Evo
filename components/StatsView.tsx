import React, { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { ActivityLog, StudySession, StudyTask, Subject } from '../types';

interface StatsViewProps {
  subjects: Subject[];
  sessions: StudySession[];
  tasks: StudyTask[];
  logs: ActivityLog[];
}

export const StatsView: React.FC<StatsViewProps> = ({
  subjects,
  sessions,
  tasks,
  logs,
}) => {
  const [subjectFilter, setSubjectFilter] = useState<string>('');
  const [granularity, setGranularity] = useState<'daily' | 'weekly'>('daily');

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

  // Daily (last 14 days) or Weekly (last 8 weeks) chart series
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

    // Weekly (last 8 weeks)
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

  // Distribution by Subject
  const subjectBreakdown = useMemo(() => {
    const totals = new Map<string, number>();
    sessions.forEach((s) => {
      const key = s.subjectId || '__general';
      totals.set(key, (totals.get(key) || 0) + s.durationMinutes);
    });
    const grandTotal = Array.from(totals.values()).reduce((a, b) => a + b, 0) || 1;
    const items = subjects.map((sub) => {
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
  }, [sessions, subjects]);

  // 12-Month Contribution Heatmap (52 weeks x 7 days)
  const heatmapWeeks = useMemo(() => {
    const activityByDay = new Map<string, number>();
    filteredSessions.forEach((s) => {
      const key = new Date(s.startedAt).toISOString().slice(0, 10);
      activityByDay.set(key, (activityByDay.get(key) || 0) + s.durationMinutes);
    });
    tasks.forEach((t) => {
      if (t.completedAt && (!subjectFilter || t.subjectId === subjectFilter)) {
        const key = new Date(t.completedAt).toISOString().slice(0, 10);
        activityByDay.set(key, (activityByDay.get(key) || 0) + 15);
      }
    });
    logs.forEach((l) => {
      const key = new Date(l.createdAt).toISOString().slice(0, 10);
      if (!activityByDay.has(key)) activityByDay.set(key, 5);
    });

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const totalDays = 52 * 7;
    const start = new Date(today);
    start.setDate(today.getDate() - (totalDays - 1));

    const weeks: Array<Array<{ date: string; minutes: number }>> = [];
    for (let w = 0; w < 52; w++) {
      const col: Array<{ date: string; minutes: number }> = [];
      for (let d = 0; d < 7; d++) {
        const cur = new Date(start);
        cur.setDate(start.getDate() + w * 7 + d);
        const key = cur.toISOString().slice(0, 10);
        col.push({ date: key, minutes: activityByDay.get(key) || 0 });
      }
      weeks.push(col);
    }
    return weeks;
  }, [filteredSessions, tasks, logs, subjectFilter]);

  const cellClass = (mins: number) => {
    if (mins === 0) return 'bg-slate-100 dark:bg-slate-800';
    if (mins < 30) return 'bg-indigo-200 dark:bg-indigo-950';
    if (mins < 60) return 'bg-indigo-400 dark:bg-indigo-700';
    if (mins < 120) return 'bg-indigo-500 dark:bg-indigo-600';
    return 'bg-indigo-700 dark:bg-indigo-400';
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
            Statistiques & Régularité
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Calculées à partir de vos sessions Focus et tâches terminées
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          >
            <option value="">Toutes les matières</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <div className="flex items-center p-1 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setGranularity('daily')}
              className={`px-3 py-1 rounded text-xs font-medium cursor-pointer ${
                granularity === 'daily'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              14 jours
            </button>
            <button
              type="button"
              onClick={() => setGranularity('weekly')}
              className={`px-3 py-1 rounded text-xs font-medium cursor-pointer ${
                granularity === 'weekly'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              8 semaines
            </button>
          </div>
        </div>
      </div>

      {/* Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Volume cumulé</p>
          <p className="mt-1 font-mono tabular-nums text-2xl font-bold">
            {(totalMinutes / 60).toFixed(1)} h
          </p>
        </div>
        <div className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Sessions Focus</p>
          <p className="mt-1 font-mono tabular-nums text-2xl font-bold">{filteredSessions.length}</p>
        </div>
        <div className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Tâches maîtrisées</p>
          <p className="mt-1 font-mono tabular-nums text-2xl font-bold">{completedTasksCount}</p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 p-6 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold">
              Temps d’étude ({granularity === 'daily' ? 'minutes par jour' : 'minutes par semaine'})
            </h3>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94A3B8" opacity={0.2} vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: 'rgba(99, 102, 241, 0.08)' }}
                  contentStyle={{
                    borderRadius: '6px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                  formatter={(value: number) => [`${value} min`, 'Étude']}
                />
                <Bar dataKey="minutes" fill="#4F46E5" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-4 p-6 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <h3 className="font-display text-sm font-semibold">Répartition par matière</h3>
          {subjectBreakdown.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
              Complétez une première session Focus pour visualiser la répartition par matière.
            </p>
          ) : (
            <div className="space-y-3">
              {subjectBreakdown.map((item) => (
                <div key={item.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium truncate pr-2">{item.name}</span>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      {item.minutes}m · {item.pct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full"
                      style={{ width: `${item.pct}%`, backgroundColor: item.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* 12-Month Heatmap */}
      <section className="p-6 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-semibold">Heatmap d’activité sur 12 mois</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Intensité quotidienne basée sur vos sessions et tâches complétées
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <span>Moins</span>
            <span className="w-3 h-3 rounded-sm bg-slate-100 dark:bg-slate-800 inline-block" />
            <span className="w-3 h-3 rounded-sm bg-indigo-200 dark:bg-indigo-950 inline-block" />
            <span className="w-3 h-3 rounded-sm bg-indigo-400 dark:bg-indigo-700 inline-block" />
            <span className="w-3 h-3 rounded-sm bg-indigo-500 dark:bg-indigo-600 inline-block" />
            <span className="w-3 h-3 rounded-sm bg-indigo-700 dark:bg-indigo-400 inline-block" />
            <span>Plus</span>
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
