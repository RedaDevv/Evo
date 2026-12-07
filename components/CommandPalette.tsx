import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  LayoutDashboard,
  GraduationCap,
  FolderKanban,
  Layers,
  BarChart3,
  Trophy,
  History,
  Settings,
  ShieldCheck,
  Plus,
  Play,
  Sun,
  Moon,
  Download,
  LogOut,
  X,
  CalendarClock,
  Palette,
  CreditCard,
  Printer,
  RefreshCw,
  Wrench,
  FileText,
  Clock,
  Compass,
} from 'lucide-react';
import { FEATURES_CATALOG } from '../services/featuresCatalog';
import {
  FlashcardDeck,
  StudyNote,
  StudyTask,
  Subject,
  ThemePreference,
  WorkspaceView,
} from '../types';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  isAdmin: boolean;
  hasPremium?: boolean;
  theme: ThemePreference;
  subjects: Subject[];
  tasks: StudyTask[];
  notes?: StudyNote[];
  decks: FlashcardDeck[];
  onNavigate: (view: WorkspaceView) => void;
  onSelectSubjectFilter: (subjectId: string) => void;
  onOpenNewGrade: () => void;
  onOpenNewTask: () => void;
  onOpenNewNote: () => void;
  onStartFocusTimer: () => void;
  onToggleTheme: () => void;
  onExportJson: () => void;
  onOpenPrintableReport?: () => void;
  onOpenCatchUpPlanning?: () => void;
  onOpenFeature?: (featureId: string) => void;
  onLogout: () => void;
}

interface PaletteItem {
  id: string;
  group: string;
  label: string;
  meta?: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

const RECENT_QUERIES_KEY = 'evo_cmd_recent_queries_v1';

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  isAdmin,
  hasPremium = false,
  theme,
  subjects,
  tasks,
  notes = [],
  decks,
  onNavigate,
  onSelectSubjectFilter,
  onOpenNewGrade,
  onOpenNewTask,
  onOpenNewNote,
  onStartFocusTimer,
  onToggleTheme,
  onExportJson,
  onOpenPrintableReport,
  onOpenCatchUpPlanning,
  onOpenFeature,
  onLogout,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [recentQueries, setRecentQueries] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_QUERIES_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const recordRecentQuery = (qText: string) => {
    const clean = qText.trim();
    if (!clean) return;
    setRecentQueries((prev) => {
      const next = [clean, ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(0, 5);
      try {
        localStorage.setItem(RECENT_QUERIES_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
    }
  }, [isOpen]);

  const items = useMemo<PaletteItem[]>(() => {
    const pages: PaletteItem[] = [
      {
        id: 'nav-dashboard',
        group: 'Navigation',
        label: 'Tableau de bord',
        meta: 'Vue principale et minuteur Focus autonome',
        icon: <LayoutDashboard size={15} />,
        onSelect: () => onNavigate('dashboard'),
      },
      {
        id: 'nav-features',
        group: 'Navigation',
        label: 'Features (100 outils & workflows)',
        meta: 'Catalogue complet filtrable par catégorie, favoris et récents',
        icon: <Compass size={15} />,
        onSelect: () => onNavigate('features'),
      },
      {
        id: 'nav-grades',
        group: 'Navigation',
        label: 'Notes & Moyennes',
        meta: 'Relevé, graphiques et simulateur de note',
        icon: <GraduationCap size={15} />,
        onSelect: () => onNavigate('grades'),
      },
      {
        id: 'nav-projects',
        group: 'Navigation',
        label: 'Devoirs, Examens & Matières',
        meta: 'Échéances, Kanban et modèles prêts à l’emploi',
        icon: <FolderKanban size={15} />,
        onSelect: () => onNavigate('projects'),
      },
      {
        id: 'nav-flashcards',
        group: 'Navigation',
        label: 'Fiches de cours & Flashcards',
        meta: 'Fiches de synthèse et répétition espacée SM-2',
        icon: <Layers size={15} />,
        onSelect: () => onNavigate('flashcards'),
      },
      {
        id: 'nav-tools',
        group: 'Navigation',
        label: 'Outils d’étude (Formules, Vocab, Examens, Routine)',
        meta: 'Sciences, langues & lectures, préparation examens et routine',
        icon: <Wrench size={15} />,
        onSelect: () => onNavigate('tools'),
      },
      {
        id: 'nav-stats',
        group: 'Navigation',
        label: 'Statistiques',
        meta: 'Courbes d’étude et heatmap annuelle',
        icon: <BarChart3 size={15} />,
        onSelect: () => onNavigate('stats'),
      },
      {
        id: 'nav-leaderboard',
        group: 'Navigation',
        label: 'Classement',
        meta: 'XP et séries actives',
        icon: <Trophy size={15} />,
        onSelect: () => onNavigate('leaderboard'),
      },
      {
        id: 'nav-history',
        group: 'Navigation',
        label: 'Historique & Sauvegardes',
        meta: 'Journaux, instantanés et exports JSON/CSV',
        icon: <History size={15} />,
        onSelect: () => onNavigate('history'),
      },
      {
        id: 'nav-planning',
        group: 'Navigation',
        label: 'Planning Algo & IA',
        meta: 'Solveur déterministe, Gemini & mode rattrapage',
        icon: <CalendarClock size={15} />,
        onSelect: () => onNavigate('planning'),
      },
      {
        id: 'nav-customization',
        group: 'Navigation',
        label: 'Studio de personnalisation',
        meta: 'Palettes, densité, widgets & règles de notes',
        icon: <Palette size={15} />,
        onSelect: () => onNavigate('customization'),
      },
      {
        id: 'nav-billing',
        group: 'Navigation',
        label: 'Soutien libre (MAD) & Reçus',
        meta: 'Contribution volontaire optionnelle, reçus et codes',
        icon: <CreditCard size={15} />,
        onSelect: () => onNavigate('billing'),
      },
      {
        id: 'nav-settings',
        group: 'Navigation',
        label: 'Paramètres',
        meta: 'Profil, thème, clé API IA et administration',
        icon: <Settings size={15} />,
        onSelect: () => onNavigate('settings'),
      },
    ];

    if (isAdmin) {
      pages.push({
        id: 'nav-admin',
        group: 'Navigation',
        label: 'Administration · Démo & Paiements MAD',
        meta: 'Validation des demandes démo, paiements et rôles RBAC',
        icon: <ShieldCheck size={15} />,
        onSelect: () => onNavigate('admin'),
      });
    }

    const actions: PaletteItem[] = [
      {
        id: 'act-new-grade',
        group: 'Actions directes',
        label: 'Ajouter une note de classe',
        meta: 'Ouvre le formulaire dans Notes & Moyennes',
        icon: <Plus size={15} />,
        onSelect: onOpenNewGrade,
      },
      {
        id: 'act-new-task',
        group: 'Actions directes',
        label: 'Ajouter un devoir ou examen',
        meta: 'Ouvre le formulaire dans Devoirs & Matières',
        icon: <Plus size={15} />,
        onSelect: onOpenNewTask,
      },
      {
        id: 'act-new-note',
        group: 'Actions directes',
        label: 'Nouvelle fiche de cours',
        meta: 'Ouvre l’éditeur de fiche de synthèse',
        icon: <Plus size={15} />,
        onSelect: onOpenNewNote,
      },
      {
        id: 'act-start-timer',
        group: 'Actions directes',
        label: 'Démarrer le minuteur Focus',
        meta: 'Lance la session sur le tableau de bord',
        icon: <Play size={15} />,
        onSelect: onStartFocusTimer,
      },
      {
        id: 'act-catchup-planning',
        group: 'Actions avancées',
        label: 'Lancer le mode rattrapage Planning',
        meta: 'Replanifie automatiquement les créneaux manqués',
        icon: <RefreshCw size={15} />,
        onSelect: () => (onOpenCatchUpPlanning ? onOpenCatchUpPlanning() : onNavigate('planning')),
      },
      {
        id: 'act-print-report',
        group: 'Actions avancées',
        label: 'Éditer le bilan scolaire imprimable (PDF)',
        meta: 'Relevé académique complet prêt à imprimer',
        icon: <Printer size={15} />,
        onSelect: () => (onOpenPrintableReport ? onOpenPrintableReport() : onNavigate('history')),
      },
      {
        id: 'act-toggle-theme',
        group: 'Actions directes',
        label: theme === 'dark' ? 'Passer au thème clair' : 'Passer au thème sombre',
        meta: 'Apparence globale',
        icon: theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />,
        onSelect: onToggleTheme,
      },
      {
        id: 'act-export',
        group: 'Actions directes',
        label: 'Exporter les données en JSON',
        meta: 'Téléchargement complet',
        icon: <Download size={15} />,
        onSelect: onExportJson,
      },
      {
        id: 'act-logout',
        group: 'Actions directes',
        label: 'Se déconnecter',
        meta: 'Fermer la session en cours',
        icon: <LogOut size={15} />,
        onSelect: onLogout,
      },
    ];

    const subjectItems: PaletteItem[] = subjects.slice(0, 10).map((s) => ({
      id: `sub-${s.id}`,
      group: 'Matières',
      label: s.name,
      meta: `Coeff. ${s.coefficient ?? 1} · Objectif ${s.targetAverage ?? 15}/20`,
      icon: <FolderKanban size={15} />,
      onSelect: () => {
        onSelectSubjectFilter(s.id);
        onNavigate('grades');
      },
    }));

    const taskItems: PaletteItem[] = tasks.slice(0, 15).map((t) => ({
      id: `task-${t.id}`,
      group: 'Devoirs & Examens',
      label: t.title,
      meta: `${t.status} · ${t.priority}`,
      icon: <FolderKanban size={15} />,
      onSelect: () => onNavigate('projects'),
    }));

    const deckItems: PaletteItem[] = decks.slice(0, 10).map((d) => ({
      id: `deck-${d.id}`,
      group: 'Paquets de flashcards',
      label: d.title,
      meta: d.description || 'Paquet SM-2',
      icon: <Layers size={15} />,
      onSelect: () => onNavigate('flashcards'),
    }));

    const noteItems: PaletteItem[] = notes.slice(0, 12).map((n) => ({
      id: `note-${n.id}`,
      group: 'Fiches de cours',
      label: n.title,
      meta: n.tags.length > 0 ? n.tags.join(', ') : 'Fiche de synthèse',
      icon: <FileText size={15} />,
      onSelect: () => onNavigate('flashcards'),
    }));

    const toolShortcuts: PaletteItem[] = [
      {
        id: 'tool-sciences',
        group: 'Outils d’étude',
        label: 'Sciences & Formules',
        meta: 'Banque de formules, règle de trois, convertisseur & chrono',
        icon: <Wrench size={15} />,
        onSelect: () => onNavigate('tools'),
      },
      {
        id: 'tool-languages',
        group: 'Outils d’étude',
        label: 'Langues & Lectures',
        meta: 'Carnet de vocabulaire, quiz et suivi de livres',
        icon: <Wrench size={15} />,
        onSelect: () => onNavigate('tools'),
      },
      {
        id: 'tool-exams',
        group: 'Outils d’étude',
        label: 'Examens & Concours',
        meta: 'Compte à rebours, checklists chapitres & sac d’examen',
        icon: <Wrench size={15} />,
        onSelect: () => onNavigate('tools'),
      },
      {
        id: 'tool-routine',
        group: 'Outils d’étude',
        label: 'Routine & Énergie',
        meta: 'Check-in du jour, routine matin/soir & bilan quotidien',
        icon: <Wrench size={15} />,
        onSelect: () => onNavigate('tools'),
      },
    ];

    const featureItems: PaletteItem[] = FEATURES_CATALOG.map((f) => ({
      id: `feat-${f.id}`,
      group: 'Features (100)',
      label: `#${f.number} · ${f.title}`,
      meta: `${f.summary} (${f.tags.join(', ')})`,
      icon: <Compass size={15} />,
      onSelect: () => {
        if (onOpenFeature) onOpenFeature(f.id);
        else onNavigate('features');
      },
    }));

    const all = [
      ...actions,
      ...pages,
      ...featureItems,
      ...toolShortcuts,
      ...subjectItems,
      ...taskItems,
      ...noteItems,
      ...deckItems,
    ];
    const q = query.trim().toLowerCase();
    if (!q) return [...actions, ...pages];
    return all.filter(
      (i) =>
        i.label.toLowerCase().includes(q) ||
        (i.meta && i.meta.toLowerCase().includes(q)) ||
        i.group.toLowerCase().includes(q)
    );
  }, [
    query,
    isAdmin,
    hasPremium,
    theme,
    subjects,
    tasks,
    notes,
    decks,
    onNavigate,
    onSelectSubjectFilter,
    onOpenNewGrade,
    onOpenNewTask,
    onOpenNewNote,
    onStartFocusTimer,
    onToggleTheme,
    onExportJson,
    onOpenPrintableReport,
    onOpenCatchUpPlanning,
    onOpenFeature,
    onLogout,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
      } else if (e.key === 'Enter' && items[selectedIndex]) {
        e.preventDefault();
        recordRecentQuery(query);
        items[selectedIndex].onSelect();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, items, selectedIndex, onClose, query]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-label="Palette de commandes"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-[var(--surface)] border border-[var(--border)] rounded-lg overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-[var(--border)] flex items-center gap-3">
          <Search size={16} className="text-[var(--text-muted)] shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Rechercher une page, matière, note, devoir ou action..."
            className="flex-1 bg-transparent text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la palette"
            className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {!query.trim() && recentQueries.length > 0 && (
          <div className="px-4 py-2 border-b border-[var(--border)] bg-[var(--surface-muted)] flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] mr-1">
              <Clock size={11} /> Récent :
            </span>
            {recentQueries.map((rq) => (
              <button
                key={rq}
                type="button"
                onClick={() => {
                  setQuery(rq);
                  setSelectedIndex(0);
                }}
                className="px-2 py-0.5 rounded border border-[var(--border)] bg-[var(--surface)] text-[11px] text-[var(--text)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                {rq}
              </button>
            ))}
          </div>
        )}

        <div className="max-h-80 overflow-y-auto divide-y divide-[var(--border)]">
          {items.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--text-muted)]">
              Aucun résultat pour « {query} ».
            </div>
          ) : (
            items.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => {
                    recordRecentQuery(query);
                    item.onSelect();
                    onClose();
                  }}
                  className={`w-full px-4 py-2.5 flex items-center justify-between text-left gap-3 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                      : 'text-[var(--text)] hover:bg-[var(--surface-muted)]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-[var(--text-muted)] shrink-0">{item.icon}</span>
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">{item.label}</p>
                      {item.meta && (
                        <p className="text-[11px] text-[var(--text-muted)] truncate">{item.meta}</p>
                      )}
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-[var(--text-muted)] shrink-0">
                    {item.group}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-[var(--border)] bg-[var(--surface-muted)] flex items-center justify-between text-[11px] text-[var(--text-muted)]">
          <span>↑↓ naviguer · Entrée exécuter · Ctrl+K ouvrir/fermer</span>
          <span className="font-mono">Échap pour fermer</span>
        </div>
      </div>
    </div>
  );
};
