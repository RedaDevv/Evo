import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import {
  LayoutDashboard,
  FolderKanban,
  Layers,
  BarChart3,
  Trophy,
  History,
  Settings,
  Search,
  Sun,
  Moon,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  Mail,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { auth, isFirebaseConfigured } from './firebase';
import { dbService } from './services/database';
import { handleSpotifyCallback } from './spotify';
import {
  ActivityLog,
  BackupRecord,
  DemoRequest,
  Flashcard,
  FlashcardDeck,
  LeaderboardEntry,
  Profile,
  StudySession,
  StudyTask,
  StudyTemplate,
  Subject,
  ThemePreference,
  WorkspaceView,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ConfigErrorScreen } from './components/Auth/ConfigErrorScreen';
import { AuthScreen } from './components/Auth/AuthScreen';
import { CommandPalette } from './components/CommandPalette';
import { DashboardView } from './components/DashboardView';
import { ProjectsView } from './components/ProjectsView';
import { FlashcardsView } from './components/FlashcardsView';
import { StatsView } from './components/StatsView';
import { LeaderboardView } from './components/LeaderboardView';
import { HistoryView } from './components/HistoryView';
import { SettingsView } from './components/SettingsView';

const NAV_ITEMS: Array<{ id: WorkspaceView; label: string; icon: React.ComponentType<{ size?: number; className?: string }> }> = [
  { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
  { id: 'projects', label: 'Projets & Matières', icon: FolderKanban },
  { id: 'flashcards', label: 'Flashcards', icon: Layers },
  { id: 'stats', label: 'Statistiques', icon: BarChart3 },
  { id: 'leaderboard', label: 'Classement', icon: Trophy },
  { id: 'history', label: 'Historique & Backups', icon: History },
  { id: 'settings', label: 'Paramètres & Rôles', icon: Settings },
];

const ROLE_LABELS: Record<Profile['role'], string> = {
  STUDENT: 'Étudiant',
  MODERATOR: 'Modérateur',
  ADMIN: 'Administrateur',
};

function formatDemoRemaining(expiresAt: number | null): string | null {
  if (!expiresAt) return null;
  const diffDays = Math.max(0, Math.ceil((expiresAt - Date.now()) / (24 * 60 * 60 * 1000)));
  return `J-${diffDays}`;
}

export const App: React.FC = () => {
  if (!isFirebaseConfigured || !auth) {
    return <ConfigErrorScreen />;
  }

  const [theme, setTheme] = useState<ThemePreference>(() => {
    try {
      const saved = localStorage.getItem('evo_theme');
      return saved === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isProfileLoading, setIsProfileLoading] = useState(false);

  const [activeView, setActiveView] = useState<WorkspaceView>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  // Domain state synced from Firestore
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [tasks, setTasks] = useState<StudyTask[]>([]);
  const [decks, setDecks] = useState<FlashcardDeck[]>([]);
  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [templates, setTemplates] = useState<StudyTemplate[]>([]);
  const [demoRequests, setDemoRequests] = useState<DemoRequest[]>([]);

  // Cross-view triggers & filters
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState('');
  const [newTaskSignal, setNewTaskSignal] = useState(0);
  const [startTimerSignal, setStartTimerSignal] = useState(0);

  // Banners & verification feedback
  const [connectionWarning, setConnectionWarning] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [isReloadingVerification, setIsReloadingVerification] = useState(false);
  const [isResendingVerification, setIsResendingVerification] = useState(false);
  const [verificationMsg, setVerificationMsg] = useState<string | null>(null);

  const pendingDemoCodeRef = useRef<string | undefined>(undefined);
  const syncedThemeOnBootRef = useRef(false);

  const showBanner = useCallback((type: 'ok' | 'err', text: string) => {
    setBanner({ type, text });
    window.setTimeout(() => setBanner(null), 6000);
  }, []);

  // Apply Tailwind dark class cleanly
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('evo_theme', theme);
    } catch {
      // ignore storage quota errors
    }
  }, [theme]);

  const handleToggleTheme = useCallback(async () => {
    const next: ThemePreference = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (profile) {
      try {
        await dbService.updateThemePreference(profile.userId, next);
      } catch {
        // non-blocking
      }
    }
  }, [theme, profile]);

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (profile) {
          setCommandOpen((prev) => !prev);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [profile]);

  // Listen for Spotify OAuth popup postMessage
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === 'SPOTIFY_AUTH_SUCCESS') {
        setActiveView('dashboard');
        showBanner('ok', 'Compte Spotify connecté avec succès.');
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [showBanner]);

  // Auth listener & DB connectivity check
  useEffect(() => {
    dbService.testConnection().then((res) => {
      if (!res.ok && res.message) {
        setConnectionWarning(res.message);
      }
    });

    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setSubjects([]);
        setTasks([]);
        setDecks([]);
        setFlashcards([]);
        setSessions([]);
        setLeaderboard([]);
        setLogs([]);
        setBackups([]);
        setTemplates([]);
        setDemoRequests([]);
        syncedThemeOnBootRef.current = false;
      }
      setIsAuthLoading(false);
    });

    return () => unsub();
  }, []);

  // Ensure verified profile + handle Spotify callback + pending demo code activation
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      setProfile(null);
      return;
    }

    let cancelled = false;
    setIsProfileLoading(true);

    (async () => {
      try {
        if (window.location.search.includes('code=')) {
          await handleSpotifyCallback(firebaseUser.uid).catch((err) => {
            console.error('Spotify callback error:', err);
          });
        }

        const ensured = await dbService.ensureProfile(firebaseUser);
        if (cancelled || !ensured) return;

        setProfile(ensured);
        if (!syncedThemeOnBootRef.current && ensured.themePreference) {
          setTheme(ensured.themePreference);
          syncedThemeOnBootRef.current = true;
        }

        const codeToActivate = pendingDemoCodeRef.current;
        if (codeToActivate) {
          pendingDemoCodeRef.current = undefined;
          try {
            const expiresAt = await dbService.activateDemoCode(ensured, codeToActivate);
            showBanner(
              'ok',
              `Accès Démo Premium activé jusqu’au ${new Date(expiresAt).toLocaleDateString('fr-FR')}.`
            );
          } catch (err: any) {
            showBanner('err', err?.message || 'Impossible d’activer le code démo.');
          }
        }
      } catch (err: any) {
        if (!cancelled) {
          showBanner('err', err?.message || 'Erreur lors du chargement du profil.');
        }
      } finally {
        if (!cancelled) {
          setIsProfileLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [firebaseUser, firebaseUser?.emailVerified, showBanner]);

  // Firestore real-time subscriptions scoped to verified user & role
  useEffect(() => {
    if (!profile) return;

    const unsubs: Array<() => void> = [
      dbService.subscribeProfile(profile.userId, (updated) => {
        setProfile(updated);
      }),
      dbService.subscribeSubjects(profile.userId, setSubjects),
      dbService.subscribeTasks(profile.userId, setTasks),
      dbService.subscribeDecks(profile.userId, setDecks),
      dbService.subscribeFlashcards(profile.userId, setFlashcards),
      dbService.subscribeStudySessions(profile.userId, setSessions),
      dbService.subscribeLeaderboard(setLeaderboard),
      dbService.subscribeActivityLogs(profile.userId, setLogs),
      dbService.subscribeBackups(profile.userId, setBackups),
      dbService.subscribeTemplates(profile, setTemplates),
    ];

    if (profile.role === 'ADMIN') {
      unsubs.push(dbService.subscribeDemoRequests(setDemoRequests));
    } else {
      setDemoRequests([]);
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [profile?.userId, profile?.role]);

  const handleAuthSuccess = (user: FirebaseUser, pendingCode?: string) => {
    if (pendingCode) {
      pendingDemoCodeRef.current = pendingCode;
    }
    setFirebaseUser(user);
  };

  const handleReloadVerification = async () => {
    setIsReloadingVerification(true);
    setVerificationMsg(null);
    try {
      const updated = await dbService.reloadCurrentUser();
      if (updated) {
        setFirebaseUser({ ...updated } as FirebaseUser);
        if (!updated.emailVerified) {
          setVerificationMsg('Votre adresse n’apparaît pas encore vérifiée. Cliquez sur le lien reçu par e-mail puis réessayez.');
        }
      }
    } catch {
      setVerificationMsg('Impossible de vérifier le statut pour le moment.');
    } finally {
      setIsReloadingVerification(false);
    }
  };

  const handleResendVerification = async () => {
    setIsResendingVerification(true);
    setVerificationMsg(null);
    try {
      await dbService.resendVerificationEmail();
      setVerificationMsg('Un nouvel e-mail de vérification vient d’être envoyé.');
    } catch {
      setVerificationMsg('Veuillez patienter quelques instants avant de renvoyer un e-mail.');
    } finally {
      setIsResendingVerification(false);
    }
  };

  const handleLogout = async () => {
    await dbService.logout();
    setActiveView('dashboard');
    setCommandOpen(false);
    setMobileMenuOpen(false);
  };

  const handleExportJson = useCallback(() => {
    const payload = {
      version: 1,
      exportedAt: Date.now(),
      subjects: subjects.map(({ userId: _u, ...rest }) => rest),
      tasks: tasks.map(({ userId: _u, ...rest }) => rest),
      flashcardDecks: decks.map(({ userId: _u, ...rest }) => rest),
      flashcards: flashcards.map(({ userId: _u, ...rest }) => rest),
      studySessions: sessions.map(({ userId: _u, ...rest }) => rest),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `evo-study-export-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showBanner('ok', 'Export JSON complet téléchargé.');
  }, [subjects, tasks, decks, flashcards, sessions, showBanner]);

  const activeNavMeta = useMemo(
    () => NAV_ITEMS.find((item) => item.id === activeView) || NAV_ITEMS[0],
    [activeView]
  );

  // Loading state
  if (isAuthLoading || (firebaseUser?.emailVerified && isProfileLoading && !profile)) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0F172A] text-[#0F172A] dark:text-[#F8FAFC] flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <Loader2 size={24} className="animate-spin text-indigo-600 dark:text-indigo-400" />
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Chargement de votre espace EVO STUDY…
          </p>
        </div>
      </div>
    );
  }

  // Unauthenticated -> Landing + Login / SignUp / Demo Request / Activation
  if (!firebaseUser) {
    return (
      <ErrorBoundary>
        <AuthScreen
          theme={theme}
          onToggleTheme={handleToggleTheme}
          currentFirebaseUser={null}
          onAuthSuccess={handleAuthSuccess}
        />
      </ErrorBoundary>
    );
  }

  // Email verification gate (strict — zero bypasses)
  if (!firebaseUser.emailVerified) {
    return (
      <ErrorBoundary>
        <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0F172A] text-[#0F172A] dark:text-[#F8FAFC] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 sm:p-8 space-y-5">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-md bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-900 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
                <Mail size={18} />
              </div>
              <div className="space-y-1">
                <h1 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                  Vérifiez votre adresse e-mail
                </h1>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Un lien de confirmation a été envoyé à{' '}
                  <span className="font-mono font-medium text-slate-900 dark:text-slate-200">
                    {firebaseUser.email}
                  </span>
                  . Activez votre compte depuis ce message pour accéder à votre espace d’étude.
                </p>
              </div>
            </div>

            {verificationMsg && (
              <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300">
                {verificationMsg}
              </div>
            )}

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleReloadVerification}
                disabled={isReloadingVerification}
                className="w-full py-2.5 px-4 rounded-md text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <RefreshCw size={14} className={isReloadingVerification ? 'animate-spin' : ''} />
                J’ai vérifié mon e-mail
              </button>

              <button
                type="button"
                onClick={handleResendVerification}
                disabled={isResendingVerification}
                className="w-full py-2.5 px-4 rounded-md text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {isResendingVerification ? 'Envoi en cours…' : 'Renvoyer l’e-mail de vérification'}
              </button>

              <button
                type="button"
                onClick={handleLogout}
                className="w-full py-2 px-4 rounded-md text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <LogOut size={14} /> Se déconnecter
              </button>
            </div>
          </div>
        </div>
      </ErrorBoundary>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0F172A] text-[#0F172A] dark:text-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-4">
          <div className="flex items-start gap-2.5 text-red-600 dark:text-red-400">
            <AlertCircle size={18} className="shrink-0 mt-0.5" />
            <p className="text-xs leading-relaxed">
              {banner?.text || 'Impossible de charger votre profil Firestore. Vérifiez les règles de sécurité et votre connexion.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="px-4 py-2 rounded-md text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            Retour à la connexion
          </button>
        </div>
      </div>
    );
  }

  const demoCountdown = profile.plan === 'PREMIUM_DEMO' ? formatDemoRemaining(profile.demoExpiresAt) : null;

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0F172A] text-[#0F172A] dark:text-[#F8FAFC] flex">
        {/* Desktop Collapsible Sidebar */}
        <aside
          className={`hidden md:flex flex-col shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 sticky top-0 h-screen transition-all duration-150 ${
            sidebarCollapsed ? 'w-16' : 'w-64'
          }`}
        >
          <div className="h-14 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            {!sidebarCollapsed && (
              <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
                EVO STUDY
              </span>
            )}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              title={sidebarCollapsed ? 'Déplier le menu' : 'Réduire le menu'}
              aria-label={sidebarCollapsed ? 'Déplier le menu' : 'Réduire le menu'}
              className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
            >
              {sidebarCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
            </button>
          </div>

          <nav className="flex-1 p-2.5 space-y-1 overflow-y-auto">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  title={sidebarCollapsed ? item.label : undefined}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-900'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100 border border-transparent'
                  } ${sidebarCollapsed ? 'justify-center px-0' : ''}`}
                >
                  <Icon size={16} className="shrink-0" />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </nav>

          <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            {!sidebarCollapsed && (
              <div className="px-2 py-1.5 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {profile.fullName}
                </p>
                <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                  {ROLE_LABELS[profile.role]} · {profile.xp} XP
                </p>
              </div>
            )}
            <button
              type="button"
              onClick={handleLogout}
              title="Se déconnecter"
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-md text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-700 dark:hover:text-red-300 transition-colors cursor-pointer ${
                sidebarCollapsed ? 'justify-center px-0' : ''
              }`}
            >
              <LogOut size={15} className="shrink-0" />
              {!sidebarCollapsed && <span>Déconnexion</span>}
            </button>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex">
            <div
              className="fixed inset-0 bg-slate-950/50"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative w-72 max-w-[85vw] bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col h-full">
              <div className="h-14 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="font-display text-base font-bold">EVO STUDY</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Fermer le menu"
                  className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
              <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveView(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-xs font-medium cursor-pointer ${
                        isActive
                          ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-900'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 border border-transparent'
                      }`}
                    >
                      <Icon size={16} />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
              <div className="p-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-md text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                >
                  <LogOut size={15} /> Déconnexion
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Main Workspace Column */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Top Workspace Bar */}
          <header className="h-14 px-4 sm:px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 sticky top-0 z-30 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Ouvrir la navigation"
                className="md:hidden p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <Menu size={16} />
              </button>
              <div className="min-w-0">
                <h1 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {activeNavMeta.label}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => setCommandOpen(true)}
                className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600 transition-colors cursor-pointer"
              >
                <Search size={13} />
                <span className="hidden sm:inline">Rechercher…</span>
                <span className="hidden lg:inline font-mono text-[10px] px-1 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500">
                  Ctrl+K
                </span>
              </button>

              <button
                type="button"
                onClick={handleToggleTheme}
                aria-label="Changer de thème"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
                <span className="hidden sm:inline">{theme === 'dark' ? 'Clair' : 'Sombre'}</span>
              </button>

              <div className="hidden lg:flex items-center gap-2 pl-2 border-l border-slate-200 dark:border-slate-800 text-xs">
                <span className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[140px]">
                  {profile.fullName}
                </span>
                <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  {profile.plan === 'PREMIUM_DEMO' && demoCountdown
                    ? `Démo ${demoCountdown}`
                    : profile.plan === 'PREMIUM'
                    ? 'Premium'
                    : 'Gratuit'}
                </span>
              </div>
            </div>
          </header>

          {/* Status & Connection Banners */}
          {(connectionWarning || banner) && (
            <div className="px-4 sm:px-6 pt-4 space-y-2 max-w-7xl w-full mx-auto">
              {connectionWarning && (
                <div className="p-3 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-200 text-xs flex items-center gap-2">
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{connectionWarning}</span>
                </div>
              )}
              {banner && (
                <div
                  className={`p-3 rounded-md border text-xs flex items-center gap-2 ${
                    banner.type === 'ok'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
                      : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200'
                  }`}
                >
                  {banner.type === 'ok' ? (
                    <CheckCircle2 size={15} className="shrink-0" />
                  ) : (
                    <AlertCircle size={15} className="shrink-0" />
                  )}
                  <span>{banner.text}</span>
                </div>
              )}
            </div>
          )}

          {/* Active View Canvas */}
          <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
            {activeView === 'dashboard' && (
              <DashboardView
                profile={profile}
                subjects={subjects}
                tasks={tasks}
                flashcards={flashcards}
                sessions={sessions}
                leaderboard={leaderboard}
                externalStartTrigger={startTimerSignal}
                onNavigate={setActiveView}
                onOpenNewTask={() => {
                  setActiveView('projects');
                  setNewTaskSignal((n) => n + 1);
                }}
              />
            )}

            {activeView === 'projects' && (
              <ProjectsView
                profile={profile}
                subjects={subjects}
                tasks={tasks}
                sessions={sessions}
                templates={templates}
                selectedSubjectFilter={selectedSubjectFilter}
                onSubjectFilterChange={setSelectedSubjectFilter}
                externalNewTaskSignal={newTaskSignal}
              />
            )}

            {activeView === 'flashcards' && (
              <FlashcardsView
                profile={profile}
                subjects={subjects}
                decks={decks}
                flashcards={flashcards}
              />
            )}

            {activeView === 'stats' && (
              <StatsView
                subjects={subjects}
                sessions={sessions}
                tasks={tasks}
                logs={logs}
              />
            )}

            {activeView === 'leaderboard' && (
              <LeaderboardView profile={profile} entries={leaderboard} />
            )}

            {activeView === 'history' && (
              <HistoryView
                profile={profile}
                subjects={subjects}
                tasks={tasks}
                decks={decks}
                flashcards={flashcards}
                sessions={sessions}
                logs={logs}
                backups={backups}
              />
            )}

            {activeView === 'settings' && (
              <SettingsView
                profile={profile}
                theme={theme}
                onToggleTheme={handleToggleTheme}
                templates={templates}
                demoRequests={demoRequests}
              />
            )}
          </main>
        </div>

        <CommandPalette
          isOpen={commandOpen}
          onClose={() => setCommandOpen(false)}
          theme={theme}
          subjects={subjects}
          tasks={tasks}
          decks={decks}
          onNavigate={setActiveView}
          onSelectSubjectFilter={setSelectedSubjectFilter}
          onOpenNewTask={() => {
            setActiveView('projects');
            setNewTaskSignal((n) => n + 1);
          }}
          onStartFocusTimer={() => {
            setActiveView('dashboard');
            setStartTimerSignal((n) => n + 1);
          }}
          onToggleTheme={handleToggleTheme}
          onExportJson={handleExportJson}
          onLogout={handleLogout}
        />
      </div>
    </ErrorBoundary>
  );
};

export default App;
