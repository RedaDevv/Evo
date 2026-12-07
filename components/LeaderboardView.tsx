import React, { useMemo, useState } from 'react';
import { EyeOff } from 'lucide-react';
import { Flashcard, GradeEntry, LeaderboardEntry, Profile, StudySession, StudyTask } from '../types';
import { dbService } from '../services/database';
import { useWorkspaceExtensions } from '../services/workspaceExtensions';

interface LeaderboardViewProps {
  profile: Profile;
  entries: LeaderboardEntry[];
  sessions?: StudySession[];
  tasks?: StudyTask[];
  grades?: GradeEntry[];
  flashcards?: Flashcard[];
}

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  profile,
  entries,
  sessions = [],
  tasks = [],
  grades = [],
  flashcards = [],
}) => {
  const [period, setPeriod] = useState<'weekly' | 'monthly' | 'global'>('global');
  const [savingAnon, setSavingAnon] = useState(false);
  const { ext, updateExt } = useWorkspaceExtensions(profile.userId);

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

  const xpBreakdown = useMemo(() => {
    const focusXp = sessions.reduce((acc, s) => acc + (s.xpEarned || 0), 0);
    const tasksXp = tasks.filter((t) => t.status === 'DONE').length * 25;
    const gradesXp = grades.length * 5;
    const flashcardsXp = flashcards.reduce((acc, c) => acc + c.repetitions * 10, 0);
    return { focusXp, tasksXp, gradesXp, flashcardsXp };
  }, [sessions, tasks, grades, flashcards]);

  const handleToggleAnonymous = async (checked: boolean) => {
    setSavingAnon(true);
    try {
      updateExt((prev) => ({
        ...prev,
        uiPrefs: {
          ...prev.uiPrefs,
          anonymousLeaderboard: checked,
        },
      }));
      await dbService.updateLeaderboardDisplayName(
        profile.userId,
        checked ? 'Étudiant anonyme' : profile.fullName
      );
    } finally {
      setSavingAnon(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Level Progress + XP Breakdown */}
      <section className="p-6 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs text-[var(--text-muted)]">Progression personnelle</p>
            <h2 className="font-display text-xl font-bold text-[var(--text)] mt-0.5 tabular-nums">
              Niveau {currentLevel} · {profile.xp} XP
            </h2>
          </div>
          <div className="text-right font-mono tabular-nums text-xs text-[var(--text-muted)]">
            <p>Série active : {profile.streak} j</p>
            <p>{xpToNext} XP avant le niveau {currentLevel + 1}</p>
          </div>
        </div>

        <div className="h-2 w-full rounded-full bg-[var(--surface-muted)] overflow-hidden">
          <div className="h-full bg-[var(--accent)] transition-all" style={{ width: `${levelProgress}%` }} />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[var(--border)] text-xs">
          <div>
            <span className="block text-[var(--text-muted)]">Sessions Focus</span>
            <span className="font-mono tabular-nums font-semibold text-[var(--text)]">
              {xpBreakdown.focusXp} XP
            </span>
          </div>
          <div>
            <span className="block text-[var(--text-muted)]">Devoirs terminés</span>
            <span className="font-mono tabular-nums font-semibold text-[var(--text)]">
              {xpBreakdown.tasksXp} XP
            </span>
          </div>
          <div>
            <span className="block text-[var(--text-muted)]">Notes ajoutées</span>
            <span className="font-mono tabular-nums font-semibold text-[var(--text)]">
              {xpBreakdown.gradesXp} XP
            </span>
          </div>
          <div>
            <span className="block text-[var(--text-muted)]">Flashcards révisées</span>
            <span className="font-mono tabular-nums font-semibold text-[var(--text)]">
              {xpBreakdown.flashcardsXp} XP
            </span>
          </div>
        </div>
      </section>

      {/* Leaderboard Table */}
      <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-[var(--text)]">
              Classement des étudiants
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Données publiques anonymisées d’e-mail · Tri en temps réel
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={ext.uiPrefs.anonymousLeaderboard}
                disabled={savingAnon}
                onChange={(e) => handleToggleAnonymous(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <EyeOff size={13} className="text-[var(--text-muted)]" />
              Masquer mon nom dans le classement
            </label>

            <div className="flex items-center p-1 rounded-md bg-[var(--surface-muted)] border border-[var(--border)]">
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
                      ? 'bg-[var(--surface)] text-[var(--text)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {sortedEntries.length === 0 ? (
          <div className="p-10 text-center text-xs text-[var(--text-muted)]">
            Aucun participant enregistré dans le classement pour le moment.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[560px]">
              <thead>
                <tr className="border-b border-[var(--border)] text-xs font-medium text-[var(--text-muted)]">
                  <th className="py-3 px-6">Rang</th>
                  <th className="py-3 px-6">Étudiant</th>
                  <th className="py-3 px-6">Niveau</th>
                  <th className="py-3 px-6 text-right">Série</th>
                  <th className="py-3 px-6 text-right">XP ({period === 'weekly' ? 'Sem.' : period === 'monthly' ? 'Mois' : 'Total'})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)] text-xs">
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
                          ? 'bg-[var(--accent-soft)] font-medium'
                          : 'hover:bg-[var(--surface-muted)]'
                      }
                    >
                      <td className="py-3.5 px-6 font-mono tabular-nums text-[var(--text-muted)]">
                        #{idx + 1}
                      </td>
                      <td className="py-3.5 px-6 text-[var(--text)]">
                        {entry.displayName} {isMe && <span className="text-[var(--accent-ink)] font-semibold">(Vous)</span>}
                      </td>
                      <td className="py-3.5 px-6 font-mono tabular-nums text-[var(--text-muted)]">
                        Niv. {level}
                      </td>
                      <td className="py-3.5 px-6 text-right font-mono tabular-nums text-[var(--text-muted)]">
                        {entry.streak} j
                      </td>
                      <td className="py-3.5 px-6 text-right font-mono tabular-nums font-semibold text-[var(--text)]">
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

