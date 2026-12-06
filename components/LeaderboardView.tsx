import React, { useMemo, useState } from 'react';
import { LeaderboardEntry, Profile } from '../types';

interface LeaderboardViewProps {
  profile: Profile;
  entries: LeaderboardEntry[];
}

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({ profile, entries }) => {
  const [period, setPeriod] = useState<'weekly' | 'monthly' | 'global'>('global');

  const sortedEntries = useMemo(() => {
    const copy = [...entries];
    copy.sort((a, b) => {
      if (period === 'weekly') return b.weeklyXp - a.weeklyXp;
      if (period === 'monthly') return b.monthlyXp - a.monthlyXp;
      return b.xp - a.xp;
    });
    return copy;
  }, [entries, period]);

  const currentLevel = Math.floor(profile.xp / 250) + 1;
  const levelProgress = Math.round(((profile.xp % 250) / 250) * 100);
  const xpToNext = 250 - (profile.xp % 250);

  return (
    <div className="space-y-6">
      {/* Level Progress */}
      <section className="p-6 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Progression personnelle</p>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
              Niveau {currentLevel} · {profile.xp} XP
            </h2>
          </div>
          <div className="text-right font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
            <p>Série active : {profile.streak} j</p>
            <p>{xpToNext} XP avant le niveau {currentLevel + 1}</p>
          </div>
        </div>

        <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div className="h-full bg-indigo-600 transition-all" style={{ width: `${levelProgress}%` }} />
        </div>
      </section>

      {/* Leaderboard Table */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Classement des étudiants
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Données publiques anonymisées d’e-mail · Tri en temps réel
            </p>
          </div>

          <div className="flex items-center p-1 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            {([
              { id: 'weekly', label: 'Semaine' },
              { id: 'monthly', label: 'Mois' },
              { id: 'global', label: 'Global' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPeriod(tab.id)}
                className={`px-3 py-1 rounded text-xs font-medium cursor-pointer ${
                  period === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {sortedEntries.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
            Aucun participant enregistré dans le classement pour le moment.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[560px]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-6">Rang</th>
                  <th className="py-3 px-6">Étudiant</th>
                  <th className="py-3 px-6">Niveau</th>
                  <th className="py-3 px-6 text-right">Série</th>
                  <th className="py-3 px-6 text-right">XP ({period === 'weekly' ? 'Sem.' : period === 'monthly' ? 'Mois' : 'Total'})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {sortedEntries.map((entry, idx) => {
                  const isMe = entry.userId === profile.userId;
                  const score =
                    period === 'weekly'
                      ? entry.weeklyXp
                      : period === 'monthly'
                      ? entry.monthlyXp
                      : entry.xp;
                  const level = Math.floor(entry.xp / 250) + 1;
                  return (
                    <tr
                      key={entry.id}
                      className={
                        isMe
                          ? 'bg-indigo-50/60 dark:bg-indigo-950/30 font-medium'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }
                    >
                      <td className="py-3.5 px-6 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        #{idx + 1}
                      </td>
                      <td className="py-3.5 px-6 text-slate-900 dark:text-slate-100">
                        {entry.displayName} {isMe && <span className="text-indigo-600 dark:text-indigo-400">(Vous)</span>}
                      </td>
                      <td className="py-3.5 px-6 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        Niv. {level}
                      </td>
                      <td className="py-3.5 px-6 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {entry.streak} j
                      </td>
                      <td className="py-3.5 px-6 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {score} XP
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
