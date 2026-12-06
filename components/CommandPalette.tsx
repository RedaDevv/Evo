import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  LayoutDashboard,
  FolderKanban,
  Layers,
  BarChart3,
  Trophy,
  History,
  Settings,
  Plus,
  Play,
  Sun,
  Moon,
  Download,
  LogOut,
  X,
} from 'lucide-react';
import {
  FlashcardDeck,
  StudyTask,
  Subject,
  ThemePreference,
  WorkspaceView,
} from '../types';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  theme: ThemePreference;
  subjects: Subject[];
  tasks: StudyTask[];
  decks: FlashcardDeck[];
  onNavigate: (view: WorkspaceView) => void;
  onSelectSubjectFilter: (subjectId: string) => void;
  onOpenNewTask: () => void;
  onStartFocusTimer: () => void;
  onToggleTheme: () => void;
  onExportJson: () => void;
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

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  theme,
  subjects,
  tasks,
  decks,
  onNavigate,
  onSelectSubjectFilter,
  onOpenNewTask,
  onStartFocusTimer,
  onToggleTheme,
  onExportJson,
  onLogout,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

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
        meta: 'Vue principale et minuteur Focus',
        icon: <LayoutDashboard size={15} />,
        onSelect: () => onNavigate('dashboard'),
      },
      {
        id: 'nav-projects',
        group: 'Navigation',
        label: 'Projets & Matières',
        meta: 'Kanban, liste des tâches et modèles',
        icon: <FolderKanban size={15} />,
        onSelect: () => onNavigate('projects'),
      },
      {
        id: 'nav-flashcards',
        group: 'Navigation',
        label: 'Flashcards',
        meta: 'Paquets et répétition espacée SM-2',
        icon: <Layers size={15} />,
        onSelect: () => onNavigate('flashcards'),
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
        meta: 'Journaux, snapshots et exports',
        icon: <History size={15} />,
        onSelect: () => onNavigate('history'),
      },
      {
        id: 'nav-settings',
        group: 'Navigation',
        label: 'Paramètres & Rôles',
        meta: 'Profil, RBAC et demandes démo',
        icon: <Settings size={15} />,
        onSelect: () => onNavigate('settings'),
      },
    ];

    const actions: PaletteItem[] = [
      {
        id: 'act-new-task',
        group: 'Actions directes',
        label: 'Créer une nouvelle tâche',
        meta: 'Ouvre le formulaire de tâche',
        icon: <Plus size={15} />,
        onSelect: onOpenNewTask,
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
      meta: `Objectif ${s.weeklyGoalHours}h/sem`,
      icon: <FolderKanban size={15} />,
      onSelect: () => {
        onSelectSubjectFilter(s.id);
        onNavigate('projects');
      },
    }));

    const taskItems: PaletteItem[] = tasks.slice(0, 15).map((t) => ({
      id: `task-${t.id}`,
      group: 'Tâches',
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

    const all = [...actions, ...pages, ...subjectItems, ...taskItems, ...deckItems];
    const q = query.trim().toLowerCase();
    if (!q) return [...actions, ...pages];
    return all.filter(
      (i) => i.label.toLowerCase().includes(q) || (i.meta && i.meta.toLowerCase().includes(q)) || i.group.toLowerCase().includes(q)
    );
  }, [
    query,
    theme,
    subjects,
    tasks,
    decks,
    onNavigate,
    onSelectSubjectFilter,
    onOpenNewTask,
    onStartFocusTimer,
    onToggleTheme,
    onExportJson,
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
        items[selectedIndex].onSelect();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, items, selectedIndex, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-slate-950/60"
      role="dialog"
      aria-modal="true"
      aria-label="Palette de commandes"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <Search size={16} className="text-slate-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Rechercher une page, matière, tâche, paquet ou action..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la palette"
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
          {items.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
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
                    item.onSelect();
                    onClose();
                  }}
                  className={`w-full px-4 py-2.5 flex items-center justify-between text-left gap-3 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-100'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-slate-400 dark:text-slate-500 shrink-0">{item.icon}</span>
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">{item.label}</p>
                      {item.meta && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{item.meta}</p>
                      )}
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500 shrink-0">
                    {item.group}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span>↑↓ pour naviguer · Entrée pour exécuter</span>
          <span className="font-mono">Échap pour fermer</span>
        </div>
      </div>
    </div>
  );
};
