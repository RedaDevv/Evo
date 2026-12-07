import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import {
  LayoutDashboard,
  GraduationCap,
  FolderKanban,
  Layers,
  BarChart3,
  Trophy,
  History,
  Settings,
  ShieldCheck,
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
  CalendarClock,
  Palette,
  CreditCard,
  Wrench,
  ArrowUp,
  WifiOff,
  Compass,
} from 'lucide-react';
import { auth, isFirebaseConfigured } from './firebase';
import { dbService } from './services/database';
import { isPremiumActive, mergeCustomization } from './services/planFeatures';
import { useWorkspaceExtensions } from './services/workspaceExtensions';
import {
  ActivityLog,
  BackupRecord,
  DemoRequest,
  Flashcard,
  FlashcardDeck,
  GradeEntry,
  LeaderboardEntry,
  PaymentRecord,
  Profile,
  StudyNote,
  StudySession,
  StudyTask,
  StudyTemplate,
  Subject,
  ThemePreference,
  UserFeedback,
  WorkspaceView,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ConfigErrorScreen } from './components/Auth/ConfigErrorScreen';
import { AuthScreen } from './components/Auth/AuthScreen';
import { DemoRequestModal } from './components/Auth/DemoRequestModal';
import { CommandPalette } from './components/CommandPalette';
import { DashboardView } from './components/DashboardView';
import { GradesView } from './components/GradesView';
import { ProjectsView } from './components/ProjectsView';
import { FlashcardsView } from './components/FlashcardsView';
import { StudyToolsView } from './components/StudyToolsView';
import { PlanningView } from './components/PlanningView';
import { StatsView } from './components/StatsView';
import { LeaderboardView } from './components/LeaderboardView';
import { HistoryView } from './components/HistoryView';
import { CustomizationView } from './components/CustomizationView';
import { BillingView } from './components/BillingView';
import { PrintableReportModal } from './components/PrintableReportModal';
import { SettingsView } from './components/SettingsView';
import { FeaturesView } from './components/FeaturesView';
import { MusicPlayerProvider } from './components/Focus/MusicPlayerContext';
import { MiniMusicPlayer } from './components/Focus/MiniMusicPlayer';

interface NavItem {
  id: WorkspaceView;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  adminOnly?: boolean;
}

const BASE_NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
  { id: 'features', label: 'Features (100)', icon: Compass },
  { id: 'grades', label: 'Notes & Moyennes', icon: GraduationCap },
  { id: 'projects', label: 'Devoirs & Matières', icon: FolderKanban },
  { id: 'planning', label: 'Planning Algo & IA', icon: CalendarClock },
  { id: 'flashcards', label: 'Fiches & Flashcards', icon: Layers },
  { id: 'tools', label: 'Outils d’étude', icon: Wrench },
  { id: 'stats', label: 'Statistiques', icon: BarChart3 },
  { id: 'leaderboard', label: 'Classement', icon: Trophy },
  { id: 'history', label: 'Historique & Backups', icon: History },
  { id: 'customization', label: 'Personnalisation', icon: Palette },
  { id: 'billing', label: 'Soutien libre (MAD)', icon: CreditCard },
  { id: 'settings', label: 'Paramètres', icon: Settings },
  { id: 'admin', label: 'Administration', icon: ShieldCheck, adminOnly: true },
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

const DEFAULT_THEME: string = 'anthropic-light';
const THEME_STORAGE_KEY = 'evo_theme_anthropic_v1';

export const App: React.FC = () => {
  if (!isFirebaseConfigured || !auth) {
    return <ConfigErrorScreen />;
  }

  const [theme, setTheme] = useState<ThemePreference>(() => {
    try {
      localStorage.removeItem('evo_theme');
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark') return 'dark';
      return DEFAULT_THEME === 'dark' ? 'dark' : 'light';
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
  const [grades, setGrades] = useState<GradeEntry[]>([]);
  const [tasks, setTasks] = useState<StudyTask[]>([]);
  const [notes, setNotes] = useState<StudyNote[]>([]);
  const [decks, setDecks] = useState<FlashcardDeck[]>([]);
  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [templates, setTemplates] = useState<StudyTemplate[]>([]);
  const [demoRequests, setDemoRequests] = useState<DemoRequest[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [feedbackItems, setFeedbackItems] = useState<UserFeedback[]>([]);

  // Cross-view triggers & filters
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState('');
  const [selectedFeatureId, setSelectedFeatureId] = useState<string | null>(null);
  const [newGradeSignal, setNewGradeSignal] = useState(0);
  const [newTaskSignal, setNewTaskSignal] = useState(0);
  const [newNoteSignal, setNewNoteSignal] = useState(0);
  const [startTimerSignal, setStartTimerSignal] = useState(0);
  const [catchUpPlanningOpen, setCatchUpPlanningOpen] = useState(false);
  const [initialAdminTab, setInitialAdminTab] = useState<'demo' | 'payments' | 'feedback' | 'rbac'>('demo');
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [printableReportOpen, setPrintableReportOpen] = useState(false);

  // Banners & verification feedback
  const [connectionWarning, setConnectionWarning] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [isReloadingVerification, setIsReloadingVerification] = useState(false);
  const [isResendingVerification, setIsResendingVerification] = useState(false);
  const [verificationMsg, setVerificationMsg] = useState<string | null>(null);

  const pendingDemoCodeRef = useRef<string | undefined>(undefined);
  const syncedThemeOnBootRef = useRef(false);

  const { ext } = useWorkspaceExtensions(profile?.userId || '');
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [showScrollTop, setShowScrollTop] = useState(false);

  const showBanner = useCallback((type: 'ok' | 'err', text: string) => {
    setBanner({ type, text });
    window.setTimeout(() => setBanner(null), 6000);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    if (profile && isPremiumActive(profile)) {
      const custom = mergeCustomization(profile.customization);
      root.setAttribute('data-accent', custom.accentPalette);
      root.setAttribute('data-density', custom.density);
      root.setAttribute('data-radius', custom.cardRadius);
    } else {
      root.setAttribute('data-accent', 'claude');
      root.setAttribute('data-density', 'standard');
      root.setAttribute('data-radius', 'standard');
    }
  }, [profile]);

  useEffect(() => {
    document.documentElement.setAttribute('data-text-scale', ext.uiPrefs.textScale || 'md');
  }, [ext.uiPrefs.textScale]);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    const onScroll = () => setShowScrollTop(window.scrollY > 400);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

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
        setGrades([]);
        setTasks([]);
        setNotes([]);
        setDecks([]);
        setFlashcards([]);
        setSessions([]);
        setLeaderboard([]);
        setLogs([]);
        setBackups([]);
        setTemplates([]);
        setDemoRequests([]);
        setPayments([]);
        setFeedbackItems([]);
        syncedThemeOnBootRef.current = false;
      }
      setIsAuthLoading(false);
    });

    return () => unsub();
  }, []);

  // Ensure verified profile + handle ?admin=demo-requests / ?admin=payments routing + pending demo code activation
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      setProfile(null);
      return;
    }

    let cancelled = false;
    setIsProfileLoading(true);

    (async () => {
      try {
        const ensured = await dbService.ensureProfile(firebaseUser);
        if (cancelled || !ensured) return;

        setProfile(ensured);
        if (!syncedThemeOnBootRef.current) {
          const explicitLocal = (() => {
            try {
              return localStorage.getItem(THEME_STORAGE_KEY);
            } catch {
              return null;
            }
          })();
          if (explicitLocal === 'dark' || explicitLocal === 'light') {
            setTheme(explicitLocal);
          } else {
            setTheme('light');
          }
          syncedThemeOnBootRef.current = true;
        }

        // Route directly to admin console if arriving via ?admin=demo-requests or ?admin=payments link
        try {
          const params = new URLSearchParams(window.location.search);
          const adminParam = params.get('admin');
          if ((adminParam === 'demo-requests' || adminParam === 'payments') && ensured.role === 'ADMIN') {
            setInitialAdminTab(adminParam === 'payments' ? 'payments' : 'demo');
            setActiveView('admin');
            params.delete('admin');
            const nextQuery = params.toString();
            window.history.replaceState({}, '', `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}`);
          }
        } catch {
          // ignore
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
      dbService.subscribeGrades(profile.userId, setGrades),
      dbService.subscribeTasks(profile.userId, setTasks),
      dbService.subscribeStudyNotes(profile.userId, setNotes),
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
      unsubs.push(dbService.subscribeAllPayments(setPayments));
      unsubs.push(dbService.subscribeAllFeedback(setFeedbackItems));
    } else {
      setDemoRequests([]);
      setFeedbackItems([]);
      unsubs.push(dbService.subscribeUserPayments(profile.userId, setPayments));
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
          setVerificationMsg(
            'Votre adresse n’apparaît pas encore vérifiée. Cliquez sur le lien reçu par e-mail puis réessayez.'
          );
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
      version: 2,
      exportedAt: Date.now(),
      subjects: subjects.map(({ userId: _u, ...rest }) => rest),
      grades: grades.map(({ userId: _u, ...rest }) => rest),
      tasks: tasks.map(({ userId: _u, ...rest }) => rest),
      studyNotes: notes.map(({ userId: _u, ...rest }) => rest),
      flashcardDecks: decks.map(({ userId: _u, ...rest }) => rest),
      flashcards: flashcards.map(({ userId: _u, ...rest }) => rest),
      studySessions: sessions.map(({ userId: _u, ...rest }) => rest),
      extensions: ext,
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
  }, [subjects, grades, tasks, notes, decks, flashcards, sessions, ext, showBanner]);

  const pendingDemoCount = useMemo(
    () => demoRequests.filter((r) => r.status === 'PENDING').length,
    [demoRequests]
  );

  const pendingPaymentCount = useMemo(
    () => payments.filter((p) => p.status === 'PENDING_VERIFICATION').length,
    [payments]
  );

  const openFeedbackCount = useMemo(
    () => feedbackItems.filter((f) => f.status === 'OPEN').length,
    [feedbackItems]
  );

  const pendingAdminCount = pendingDemoCount + pendingPaymentCount + openFeedbackCount;

  const handleOpenFeature = useCallback((featureId: string) => {
    setSelectedFeatureId(featureId);
    setActiveView('features');
  }, []);

  const visibleNavItems = useMemo(() => {
    return BASE_NAV_ITEMS.filter((item) => !item.adminOnly || profile?.role === 'ADMIN');
  }, [profile?.role]);

  const activeNavMeta = useMemo(
    () => visibleNavItems.find((item) => item.id === activeView) || visibleNavItems[0],
    [activeView, visibleNavItems]
  );

  if (isAuthLoading || (firebaseUser?.emailVerified && isProfileLoading && !profile)) {
    return (
      <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <Loader2 size={24} className="animate-spin text-[var(--accent)]" />
          <p className="text-xs font-medium text-[var(--text-muted)]">
            Chargement de votre espace EVO STUDY…
          </p>
        </div>
      </div>
    );
  }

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

  if (!firebaseUser.emailVerified) {
    return (
      <ErrorBoundary>
        <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[var(--surface)] border border-[var(--border)] rounded-lg p-6 sm:p-8 space-y-5">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-md bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent)] shrink-0">
                <Mail size={18} />
              </div>
              <div className="space-y-1">
                <h1 className="font-display text-lg font-bold text-[var(--text)]">
                  Vérifiez votre adresse e-mail
                </h1>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  Un lien de confirmation a été envoyé à{' '}
                  <span className="font-mono font-medium text-[var(--text)]">
                    {firebaseUser.email}
                  </span>
                  . Activez votre compte depuis ce message pour accéder à votre espace d’étude.
                </p>
              </div>
            </div>

            {verificationMsg && (
              <div className="p-3 rounded-md bg-[var(--surface-muted)] border border-[var(--border)] text-xs text-[var(--text)]">
                {verificationMsg}
              </div>
            )}

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleReloadVerification}
                disabled={isReloadingVerification}
                className="w-full py-2.5 px-4 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-white flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <RefreshCw size={14} className={isReloadingVerification ? 'animate-spin' : ''} />
                J’ai vérifié mon e-mail
              </button>

              <button
                type="button"
                onClick={handleResendVerification}
                disabled={isResendingVerification}
                className="w-full py-2.5 px-4 rounded-md text-xs font-medium border border-[var(--border)] text-[var(--text)] hover:bg-[var(--surface-muted)] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {isResendingVerification ? 'Envoi en cours…' : 'Renvoyer l’e-mail de vérification'}
              </button>

              <button
                type="button"
                onClick={handleLogout}
                className="w-full py-2 px-4 rounded-md text-xs font-medium text-[var(--text-muted)] hover:text-red-600 dark:hover:text-red-400 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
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
      <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[var(--surface)] border border-[var(--border)] rounded-lg p-6 space-y-4">
          <div className="flex items-start gap-2.5 text-red-600 dark:text-red-400">
            <AlertCircle size={18} className="shrink-0 mt-0.5" />
            <p className="text-xs leading-relaxed">
              {banner?.text ||
                'Impossible de charger votre profil Firestore. Vérifiez les règles de sécurité et votre connexion.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="px-4 py-2 rounded-md text-xs font-medium border border-[var(--border)] hover:bg-[var(--surface-muted)] cursor-pointer"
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
      <MusicPlayerProvider>
      <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex">
        {/* Desktop Collapsible Sidebar */}
        <aside
          className={`hidden md:flex flex-col shrink-0 border-r border-[var(--border)] bg-[var(--surface)] sticky top-0 h-screen transition-all duration-150 ${
            sidebarCollapsed ? 'w-16' : 'w-64'
          }`}
        >
          <div className="h-14 px-4 border-b border-[var(--border)] flex items-center justify-between">
            {!sidebarCollapsed && (
              <span className="font-display text-base font-bold tracking-tight text-[var(--text)]">
                EVO STUDY
              </span>
            )}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              title={sidebarCollapsed ? 'Déplier le menu' : 'Réduire le menu'}
              aria-label={sidebarCollapsed ? 'Déplier le menu' : 'Réduire le menu'}
              className="p-1.5 rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)] cursor-pointer"
            >
              {sidebarCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
            </button>
          </div>

          <nav className="flex-1 p-2.5 space-y-1 overflow-y-auto">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              const showBadge = item.id === 'admin' && pendingAdminCount > 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'planning') setCatchUpPlanningOpen(false);
                    setActiveView(item.id);
                  }}
                  title={sidebarCollapsed ? item.label : undefined}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)] border border-[var(--accent-border)]'
                      : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)] border border-transparent'
                  } ${sidebarCollapsed ? 'justify-center px-0' : ''}`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon size={16} className="shrink-0" />
                    {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                  </span>
                  {!sidebarCollapsed && showBadge && (
                    <span className="font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded bg-[var(--accent)] text-white shrink-0">
                      {pendingAdminCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="p-3 border-t border-[var(--border)] space-y-2">
            {!sidebarCollapsed && (
              <div className="px-2 py-1.5 rounded-md bg-[var(--surface-muted)] border border-[var(--border)]">
                <p className="text-xs font-semibold text-[var(--text)] truncate">
                  {profile.fullName}
                </p>
                <p className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums mt-0.5">
                  {ROLE_LABELS[profile.role]} · {profile.xp} XP
                </p>
              </div>
            )}
            <button
              type="button"
              onClick={handleLogout}
              title="Se déconnecter"
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-md text-xs font-medium text-[var(--text-muted)] hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-700 dark:hover:text-red-300 transition-colors cursor-pointer ${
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
            <div className="fixed inset-0 bg-black/45" onClick={() => setMobileMenuOpen(false)} />
            <aside className="relative w-72 max-w-[85vw] bg-[var(--surface)] border-r border-[var(--border)] flex flex-col h-full">
              <div className="h-14 px-4 border-b border-[var(--border)] flex items-center justify-between">
                <span className="font-display text-base font-bold text-[var(--text)]">EVO STUDY</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Fermer le menu"
                  className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
              <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
                {visibleNavItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeView === item.id;
                  const showBadge = item.id === 'admin' && pendingAdminCount > 0;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (item.id === 'planning') setCatchUpPlanningOpen(false);
                        setActiveView(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-md text-xs font-medium cursor-pointer ${
                        isActive
                          ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)] border border-[var(--accent-border)]'
                          : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)] border border-transparent'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <Icon size={16} />
                        <span>{item.label}</span>
                      </span>
                      {showBadge && (
                        <span className="font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded bg-[var(--accent)] text-white">
                          {pendingAdminCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
              <div className="p-3 border-t border-[var(--border)]">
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
          <header className="h-14 px-4 sm:px-6 border-b border-[var(--border)] bg-[var(--surface)] sticky top-0 z-30 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Ouvrir la navigation"
                className="md:hidden p-1.5 rounded-md border border-[var(--border)] text-[var(--text)] cursor-pointer"
              >
                <Menu size={16} />
              </button>
              <div className="min-w-0">
                <h1 className="font-display text-sm sm:text-base font-semibold text-[var(--text)] truncate">
                  {activeNavMeta.label}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => setCommandOpen(true)}
                className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-muted)] text-xs text-[var(--text-muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
              >
                <Search size={13} />
                <span className="hidden sm:inline">Rechercher…</span>
                <span className="hidden lg:inline font-mono text-[10px] px-1 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)]">
                  Ctrl+K
                </span>
              </button>

              <button
                type="button"
                onClick={handleToggleTheme}
                aria-label="Changer de thème"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[var(--border)] text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer"
              >
                {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
                <span className="hidden sm:inline">{theme === 'dark' ? 'Clair' : 'Sombre'}</span>
              </button>

              <div className="hidden lg:flex items-center gap-2 pl-2 border-l border-[var(--border)] text-xs">
                <span className="font-medium text-[var(--text)] truncate max-w-[140px]">
                  {profile.fullName}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveView(profile.role === 'ADMIN' ? 'admin' : 'settings')}
                  className="font-mono text-[11px] px-2 py-0.5 rounded bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--text)] hover:opacity-85 cursor-pointer"
                >
                  {profile.role === 'ADMIN'
                    ? 'Admin'
                    : profile.plan === 'PREMIUM'
                    ? 'Soutien actif'
                    : 'Accès libre'}
                </button>
              </div>
            </div>
          </header>

          {/* Status & Connection Banners */}
          {(isOffline || connectionWarning || banner) && (
            <div className="px-4 sm:px-6 pt-4 space-y-2 max-w-7xl w-full mx-auto print-hidden">
              {isOffline && (
                <div className="p-3 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-200 text-xs flex items-center gap-2">
                  <WifiOff size={15} className="shrink-0" />
                  <span>
                    Mode hors ligne détecté — vos outils locaux restent actifs et vos données se resynchroniseront au retour du réseau.
                  </span>
                </div>
              )}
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
                theme={theme}
                subjects={subjects}
                grades={grades}
                tasks={tasks}
                notes={notes}
                flashcards={flashcards}
                sessions={sessions}
                leaderboard={leaderboard}
                externalStartTrigger={startTimerSignal}
                onNavigate={setActiveView}
                onOpenNewGrade={() => {
                  setActiveView('grades');
                  setNewGradeSignal((n) => n + 1);
                }}
                onOpenNewTask={() => {
                  setActiveView('projects');
                  setNewTaskSignal((n) => n + 1);
                }}
                onOpenNewNote={() => {
                  setActiveView('flashcards');
                  setNewNoteSignal((n) => n + 1);
                }}
                onOpenFeature={handleOpenFeature}
              />
            )}

            {activeView === 'features' && (
              <FeaturesView
                profile={profile}
                subjects={subjects}
                grades={grades}
                tasks={tasks}
                notes={notes}
                decks={decks}
                flashcards={flashcards}
                sessions={sessions}
                backups={backups}
                initialFeatureId={selectedFeatureId}
                onClearInitialFeature={() => setSelectedFeatureId(null)}
                onNavigate={setActiveView}
                onOpenPrintableReport={() => setPrintableReportOpen(true)}
                onOpenCatchUpPlanning={() => {
                  setCatchUpPlanningOpen(true);
                  setActiveView('planning');
                }}
              />
            )}

            {activeView === 'grades' && (
              <GradesView
                profile={profile}
                subjects={subjects}
                grades={grades}
                selectedSubjectFilter={selectedSubjectFilter}
                onSubjectFilterChange={setSelectedSubjectFilter}
                externalNewGradeSignal={newGradeSignal}
                onUpgradeBilling={() => setActiveView('billing')}
                onRequestDemo={() => setDemoModalOpen(true)}
                onActivateCode={() => setActiveView('billing')}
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

            {activeView === 'planning' && (
              <PlanningView
                profile={profile}
                subjects={subjects}
                grades={grades}
                tasks={tasks}
                flashcards={flashcards}
                initialCatchUpOpen={catchUpPlanningOpen}
                onUpgradeBilling={() => setActiveView('billing')}
                onRequestDemo={() => setDemoModalOpen(true)}
                onActivateCode={() => setActiveView('billing')}
              />
            )}

            {activeView === 'flashcards' && (
              <FlashcardsView
                profile={profile}
                subjects={subjects}
                notes={notes}
                decks={decks}
                flashcards={flashcards}
                externalNewNoteSignal={newNoteSignal}
                onUpgradeBilling={() => setActiveView('billing')}
                onRequestDemo={() => setDemoModalOpen(true)}
                onActivateCode={() => setActiveView('billing')}
              />
            )}

            {activeView === 'tools' && (
              <StudyToolsView profile={profile} subjects={subjects} />
            )}

            {activeView === 'stats' && (
              <StatsView
                profile={profile}
                subjects={subjects}
                grades={grades}
                flashcards={flashcards}
                sessions={sessions}
                tasks={tasks}
                logs={logs}
                onUpgradeBilling={() => setActiveView('billing')}
                onRequestDemo={() => setDemoModalOpen(true)}
                onActivateCode={() => setActiveView('billing')}
              />
            )}

            {activeView === 'leaderboard' && (
              <LeaderboardView
                profile={profile}
                entries={leaderboard}
                sessions={sessions}
                tasks={tasks}
                grades={grades}
                flashcards={flashcards}
              />
            )}

            {activeView === 'history' && (
              <HistoryView
                profile={profile}
                subjects={subjects}
                grades={grades}
                tasks={tasks}
                notes={notes}
                decks={decks}
                flashcards={flashcards}
                sessions={sessions}
                logs={logs}
                backups={backups}
                onUpgradeBilling={() => setActiveView('billing')}
                onRequestDemo={() => setDemoModalOpen(true)}
                onActivateCode={() => setActiveView('billing')}
              />
            )}

            {activeView === 'customization' && (
              <CustomizationView
                profile={profile}
                onUpgradeBilling={() => setActiveView('billing')}
                onRequestDemo={() => setDemoModalOpen(true)}
                onActivateCode={() => setActiveView('billing')}
              />
            )}

            {activeView === 'billing' && (
              <BillingView
                profile={profile}
                payments={payments}
                onActivateDemoCode={async (code) => {
                  const exp = await dbService.activateDemoCode(profile, code);
                  showBanner(
                    'ok',
                    `Accès Démo Premium activé jusqu’au ${new Date(exp).toLocaleDateString('fr-FR')}.`
                  );
                }}
                onOpenDemoRequest={() => setDemoModalOpen(true)}
                onNavigate={setActiveView}
              />
            )}

            {activeView === 'settings' && (
              <SettingsView
                mode="settings"
                profile={profile}
                theme={theme}
                onToggleTheme={handleToggleTheme}
                templates={templates}
                demoRequests={demoRequests}
                payments={payments}
                feedbackItems={feedbackItems}
                onOpenAdmin={() => setActiveView('admin')}
                onNavigate={setActiveView}
              />
            )}

            {activeView === 'admin' && (
              <SettingsView
                mode="admin"
                profile={profile}
                theme={theme}
                onToggleTheme={handleToggleTheme}
                templates={templates}
                demoRequests={demoRequests}
                payments={payments}
                feedbackItems={feedbackItems}
                initialAdminTab={initialAdminTab}
                onNavigate={setActiveView}
              />
            )}
          </main>
          <footer className="px-4 sm:px-6 py-4 border-t border-[var(--border)] text-[11px] text-[var(--text-muted)] flex flex-wrap items-center justify-between gap-3 max-w-7xl w-full mx-auto print-hidden">
            <span>EVO STUDY · Espace d’étude gratuit et sans distraction</span>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setActiveView('settings')}
                className="hover:text-[var(--text)] underline-offset-2 hover:underline cursor-pointer"
              >
                Aide &amp; FAQ
              </button>
              <button
                type="button"
                onClick={() => setCommandOpen(true)}
                className="hover:text-[var(--text)] underline-offset-2 hover:underline cursor-pointer"
              >
                Palette rapide (Ctrl+K)
              </button>
            </div>
          </footer>
          <MiniMusicPlayer />
        </div>

        {showScrollTop && (
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label="Revenir en haut de page"
            className="fixed bottom-20 right-5 z-30 p-2.5 rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-muted)] shadow-sm cursor-pointer print-hidden"
          >
            <ArrowUp size={15} />
          </button>
        )}

        <CommandPalette
          isOpen={commandOpen}
          onClose={() => setCommandOpen(false)}
          isAdmin={profile.role === 'ADMIN'}
          hasPremium={true}
          theme={theme}
          subjects={subjects}
          tasks={tasks}
          notes={notes}
          decks={decks}
          onNavigate={setActiveView}
          onSelectSubjectFilter={setSelectedSubjectFilter}
          onOpenNewGrade={() => {
            setActiveView('grades');
            setNewGradeSignal((n) => n + 1);
          }}
          onOpenNewTask={() => {
            setActiveView('projects');
            setNewTaskSignal((n) => n + 1);
          }}
          onOpenNewNote={() => {
            setActiveView('flashcards');
            setNewNoteSignal((n) => n + 1);
          }}
          onStartFocusTimer={() => {
            setActiveView('dashboard');
            setStartTimerSignal((n) => n + 1);
          }}
          onOpenCatchUpPlanning={() => {
            setCatchUpPlanningOpen(true);
            setActiveView('planning');
          }}
          onOpenPrintableReport={() => {
            setPrintableReportOpen(true);
          }}
          onOpenFeature={handleOpenFeature}
          onToggleTheme={handleToggleTheme}
          onExportJson={handleExportJson}
          onLogout={handleLogout}
        />

        <DemoRequestModal isOpen={demoModalOpen} onClose={() => setDemoModalOpen(false)} />

        {printableReportOpen && (
          <PrintableReportModal
            profile={profile}
            subjects={subjects}
            grades={grades}
            tasks={tasks}
            sessions={sessions}
            onClose={() => setPrintableReportOpen(false)}
          />
        )}
      </div>
      </MusicPlayerProvider>
    </ErrorBoundary>
  );
};

export default App;
