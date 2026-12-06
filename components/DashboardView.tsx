import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  CheckCircle2,
  Volume2,
  Music,
  ExternalLink,
  Plus,
  ArrowRight,
} from 'lucide-react';
import {
  AmbientSoundKind,
  Flashcard,
  LeaderboardEntry,
  Profile,
  StudySession,
  StudySessionMode,
  StudyTask,
  Subject,
  WorkspaceView,
} from '../types';
import { dbService } from '../services/database';
import { focusAudioEngine } from '../services/audioEngine';
import { getValidAccessToken, redirectToSpotifyAuth } from '../spotify';

interface DashboardViewProps {
  profile: Profile;
  subjects: Subject[];
  tasks: StudyTask[];
  flashcards: Flashcard[];
  sessions: StudySession[];
  leaderboard: LeaderboardEntry[];
  externalStartTrigger: number;
  onNavigate: (view: WorkspaceView) => void;
  onOpenNewTask: () => void;
}

interface SpotifyPlaylistItem {
  id: string;
  name: string;
  tracksCount: number;
  url: string;
}

function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  profile,
  subjects,
  tasks,
  flashcards,
  sessions,
  leaderboard,
  externalStartTrigger,
  onNavigate,
  onOpenNewTask,
}) => {
  // Focus Timer State
  const [presetMode, setPresetMode] = useState<StudySessionMode>('POMODORO');
  const [customMinutes, setCustomMinutes] = useState(40);
  const [phase, setPhase] = useState<'work' | 'break'>('work');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [isRunning, setIsRunning] = useState(false);
  const sessionStartRef = useRef<number | null>(null);
  const [timerFeedback, setTimerFeedback] = useState<string | null>(null);

  // Audio & Spotify State
  const [ambientKind, setAmbientKind] = useState<AmbientSoundKind>('none');
  const [volume, setVolume] = useState(0.45);
  const [spotifyConnected, setSpotifyConnected] = useState(false);
  const [spotifyPlaylists, setSpotifyPlaylists] = useState<SpotifyPlaylistItem[]>([]);
  const [spotifyError, setSpotifyError] = useState<string | null>(null);

  const workMinutes = presetMode === 'POMODORO' ? 25 : presetMode === 'DEEP_50' ? 50 : Math.max(5, Math.min(180, customMinutes));
  const breakMinutes = presetMode === 'POMODORO' ? 5 : presetMode === 'DEEP_50' ? 10 : 5;

  // Trigger start from Ctrl+K Command Palette
  useEffect(() => {
    if (externalStartTrigger > 0) {
      if (!sessionStartRef.current) sessionStartRef.current = Date.now();
      setIsRunning(true);
    }
  }, [externalStartTrigger]);

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      focusAudioEngine.stop();
    };
  }, []);

  // Load Spotify connection status if tokens exist in Firestore
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const token = await getValidAccessToken(profile.userId);
        if (!active || !token) return;
        setSpotifyConnected(true);
        const res = await fetch('https://api.spotify.com/v1/me/playlists?limit=6', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok && active) {
          const data = await res.json();
          const list = Array.isArray(data.items)
            ? data.items.map((item: any) => ({
                id: item.id,
                name: item.name,
                tracksCount: item.tracks?.total || 0,
                url: item.external_urls?.spotify || 'https://open.spotify.com',
              }))
            : [];
          setSpotifyPlaylists(list);
        }
      } catch {
        if (active) setSpotifyConnected(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [profile.userId]);

  const handleModeChange = (mode: StudySessionMode) => {
    setIsRunning(false);
    sessionStartRef.current = null;
    setPresetMode(mode);
    setPhase('work');
    const mins = mode === 'POMODORO' ? 25 : mode === 'DEEP_50' ? 50 : customMinutes;
    setSecondsLeft(mins * 60);
  };

  const handleCustomMinutesChange = (val: number) => {
    const clamped = Math.max(5, Math.min(180, val || 25));
    setCustomMinutes(clamped);
    if (presetMode === 'CUSTOM' && !isRunning && phase === 'work') {
      setSecondsLeft(clamped * 60);
    }
  };

  const completeWorkSession = async (elapsedMinutes: number) => {
    const duration = Math.max(1, Math.round(elapsedMinutes));
    const startedAt = sessionStartRef.current || Date.now() - duration * 60 * 1000;
    const endedAt = Date.now();
    sessionStartRef.current = null;
    try {
      const xp = await dbService.recordStudySession(profile, {
        subjectId: selectedSubjectId || null,
        durationMinutes: duration,
        mode: presetMode,
        startedAt,
        endedAt,
      });
      setTimerFeedback(`Session enregistrée (${duration} min · +${xp} XP).`);
      setTimeout(() => setTimerFeedback(null), 5000);
    } catch (err: any) {
      setTimerFeedback(err?.message || 'Erreur lors de la sauvegarde de la session.');
    }
  };

  useEffect(() => {
    if (!isRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          if (phase === 'work') {
            completeWorkSession(workMinutes);
            setPhase('break');
            return breakMinutes * 60;
          } else {
            setIsRunning(false);
            setPhase('work');
            return workMinutes * 60;
          }
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRunning, phase, workMinutes, breakMinutes]);

  const handleToggleRun = () => {
    if (!isRunning) {
      if (!sessionStartRef.current && phase === 'work') {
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
    setSecondsLeft(workMinutes * 60);
  };

  const handleFinishEarly = async () => {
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

  const handleConnectSpotify = async () => {
    setSpotifyError(null);
    try {
      await redirectToSpotifyAuth();
    } catch (err: any) {
      setSpotifyError(err?.message || 'Impossible d’ouvrir la connexion Spotify.');
    }
  };

  // Computed Real KPIs
  const todayMinutes = useMemo(() => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const ts = startOfDay.getTime();
    return sessions
      .filter((s) => s.startedAt >= ts)
      .reduce((acc, s) => acc + s.durationMinutes, 0);
  }, [sessions]);

  const dueCardsCount = useMemo(() => {
    const now = Date.now();
    return flashcards.filter((c) => c.nextReviewAt <= now).length;
  }, [flashcards]);

  const myRank = useMemo(() => {
    const idx = leaderboard.findIndex((entry) => entry.userId === profile.userId);
    return idx >= 0 ? idx + 1 : null;
  }, [leaderboard, profile.userId]);

  const priorityTasks = useMemo(() => {
    const weight = { HIGH: 0, MEDIUM: 1, LOW: 2 };
    return tasks
      .filter((t) => t.status !== 'DONE')
      .sort((a, b) => weight[a.priority] - weight[b.priority])
      .slice(0, 6);
  }, [tasks]);

  const subjectNameMap = useMemo(() => {
    const map = new Map<string, string>();
    subjects.forEach((s) => map.set(s.id, s.name));
    return map;
  }, [subjects]);

  const minsDisplay = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secsDisplay = String(secondsLeft % 60).padStart(2, '0');
  const currentLevel = Math.floor(profile.xp / 250) + 1;

  return (
    <div className="space-y-6">
      {/* 4 KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Temps étudié aujourd’hui</p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-slate-100">
            {formatDuration(todayMinutes)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {sessions.length} session{sessions.length > 1 ? 's' : ''} enregistrée{sessions.length > 1 ? 's' : ''}
          </p>
        </div>

        <div className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Série en cours</p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-slate-100">
            {profile.streak} j
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {profile.lastStudyDate ? `Dernière activité · ${profile.lastStudyDate}` : 'Complétez une session pour démarrer'}
          </p>
        </div>

        <div className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Cartes dues aujourd’hui</p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-slate-100">
            {dueCardsCount}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('flashcards')}
            className="mt-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            Ouvrir les flashcards <ArrowRight size={12} />
          </button>
        </div>

        <div className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Progression & Rang</p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-slate-100">
            {profile.xp} XP
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Niveau {currentLevel} {myRank ? `· Rang #${myRank}` : '· Non classé'}
          </p>
        </div>
      </div>

      {/* Main Split: Focus Timer + Ambient/Spotify */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Focus Timer */}
        <section className="lg:col-span-7 p-6 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Chronomètre Focus
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {phase === 'work' ? 'Phase de travail concentré' : 'Phase de pause'} · Sauvegarde automatique dans
                studySessions
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              {([
                { id: 'POMODORO', label: '25 / 5' },
                { id: 'DEEP_50', label: '50 / 10' },
                { id: 'CUSTOM', label: 'Personnalisé' },
              ] as const).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleModeChange(m.id)}
                  className={`px-3 py-1 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    presetMode === m.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div>
              <p className="font-mono tabular-nums text-5xl sm:text-6xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {minsDisplay}:{secsDisplay}
              </p>
              {timerFeedback && (
                <p className="mt-2 text-xs font-medium text-emerald-600 dark:text-emerald-400">{timerFeedback}</p>
              )}
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Matière associée
                </label>
                <select
                  value={selectedSubjectId}
                  onChange={(e) => setSelectedSubjectId(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                >
                  <option value="">Travail général (sans matière)</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              {presetMode === 'CUSTOM' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Durée (minutes)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={180}
                    value={customMinutes}
                    onChange={(e) => handleCustomMinutesChange(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={handleToggleRun}
              className="px-4 py-2 rounded-md text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              {isRunning ? <Pause size={14} /> : <Play size={14} />}
              {isRunning ? 'Pause' : 'Démarrer'}
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="px-4 py-2 rounded-md text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw size={14} /> Réinitialiser
            </button>
            {phase === 'work' && secondsLeft < workMinutes * 60 && (
              <button
                type="button"
                onClick={handleFinishEarly}
                className="px-4 py-2 rounded-md text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <CheckCircle2 size={14} /> Terminer & enregistrer
              </button>
            )}
          </div>
        </section>

        {/* Ambient Audio + Spotify */}
        <section className="lg:col-span-5 p-6 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Volume2 size={16} className="text-indigo-600 dark:text-indigo-400" />
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Ambiance sonore & Spotify
                </h2>
              </div>
              <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                Vol. {Math.round(volume * 100)}%
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {([
                { id: 'none', label: 'Silence' },
                { id: 'rain', label: 'Pluie calme' },
                { id: 'whitenoise', label: 'Bruit blanc' },
                { id: 'neutral_40hz', label: 'Fréquence 40 Hz' },
              ] as const).map((sound) => (
                <button
                  key={sound.id}
                  type="button"
                  onClick={() => handleAmbientChange(sound.id)}
                  className={`px-3 py-2 rounded-md border text-xs font-medium text-left transition-colors cursor-pointer ${
                    ambientKind === sound.id
                      ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                      : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  {sound.label}
                </button>
              ))}
            </div>

            <div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={volume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                aria-label="Volume ambiance sonore"
                className="w-full accent-indigo-600"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <Music size={15} className="text-indigo-600 dark:text-indigo-400" />
                Intégration Spotify
              </div>
              {spotifyConnected ? (
                <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">Connecté</span>
              ) : (
                <button
                  type="button"
                  onClick={handleConnectSpotify}
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  Connecter Spotify
                </button>
              )}
            </div>

            {spotifyError && <p className="text-xs text-red-600 dark:text-red-400">{spotifyError}</p>}

            {spotifyConnected && spotifyPlaylists.length > 0 ? (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-md max-h-32 overflow-y-auto">
                {spotifyPlaylists.map((pl) => (
                  <a
                    key={pl.id}
                    href={pl.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-2 flex items-center justify-between text-xs hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <span className="truncate font-medium text-slate-800 dark:text-slate-200">{pl.name}</span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0 ml-2">
                      {pl.tracksCount} <ExternalLink size={11} />
                    </span>
                  </a>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {spotifyConnected
                  ? 'Compte Spotify lié. Lancez votre playlist depuis votre lecteur Spotify.'
                  : 'Liez votre compte Spotify via OAuth PKCE pour accéder à vos playlists de concentration.'}
              </p>
            )}
          </div>
        </section>
      </div>

      {/* Priority Tasks */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Tâches prioritaires
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Prochaines actions ordonnées par niveau de priorité
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenNewTask}
              className="px-3 py-1.5 rounded-md text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus size={14} /> Nouvelle tâche
            </button>
          </div>
        </div>

        {priorityTasks.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Aucune tâche en attente pour le moment.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ajoutez votre première tâche ou clonez un modèle depuis Projets & Matières.
            </p>
            <button
              type="button"
              onClick={onOpenNewTask}
              className="px-4 py-2 rounded-md text-xs font-semibold border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Créer une tâche
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {priorityTasks.map((task) => {
              const subjectLabel = task.subjectId ? subjectNameMap.get(task.subjectId) : null;
              return (
                <div
                  key={task.id}
                  className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => dbService.updateTask(profile, task, { status: 'DONE' })}
                      title="Marquer comme terminé"
                      className="w-5 h-5 rounded border border-slate-300 dark:border-slate-600 hover:border-indigo-600 flex items-center justify-center text-transparent hover:text-indigo-600 transition-colors shrink-0 cursor-pointer"
                    >
                      <CheckCircle2 size={14} />
                    </button>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{task.title}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {subjectLabel || 'Général'} · Priorité{' '}
                        {task.priority === 'HIGH' ? 'Haute' : task.priority === 'MEDIUM' ? 'Moyenne' : 'Basse'} ·{' '}
                        <span className="font-mono tabular-nums">{task.estimatedMinutes} min</span>
                        {task.dueDate ? ` · Échéance ${task.dueDate}` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('projects')}
                    className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline shrink-0 cursor-pointer"
                  >
                    Ouvrir
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
