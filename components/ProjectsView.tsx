import React, { useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  Edit3,
  Copy,
  Kanban,
  List,
  Search,
  ChevronRight,
  ChevronLeft,
  BookOpen,
  X,
  Check,
  CheckCircle2,
} from 'lucide-react';
import {
  Profile,
  StudySession,
  StudyTask,
  StudyTemplate,
  Subject,
  TaskPriority,
  TaskStatus,
  TaskType,
} from '../types';
import { dbService } from '../services/database';

interface ProjectsViewProps {
  profile: Profile;
  subjects: Subject[];
  tasks: StudyTask[];
  sessions: StudySession[];
  templates: StudyTemplate[];
  selectedSubjectFilter: string;
  onSubjectFilterChange: (id: string) => void;
  externalNewTaskSignal: number;
}

const SOBER_COLORS = ['#C96442', '#0F766E', '#1E3A8A', '#92400E', '#475569', '#881337'];

type DeadlineFilter = 'ALL' | 'TODAY' | 'WEEK' | 'OVERDUE' | 'ACTIVE';

const COLUMNS: Array<{ id: TaskStatus; label: string }> = [
  { id: 'TODO', label: 'À faire' },
  { id: 'IN_PROGRESS', label: 'En cours' },
  { id: 'REVIEW', label: 'En révision' },
  { id: 'DONE', label: 'Terminé / Maîtrisé' },
];

const TYPE_LABELS: Record<TaskType, string> = {
  HOMEWORK: 'Devoir',
  EXAM: 'Examen / DS',
  REVISION: 'Révision',
  PROJECT: 'Projet',
};

function getDiffDays(dueDate: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(`${dueDate}T00:00:00`);
  return Math.round((due.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
}

function getDeadlineBucket(task: StudyTask): { key: string; label: string; order: number } {
  if (task.status === 'DONE') return { key: 'done', label: 'Terminés', order: 5 };
  if (!task.dueDate) return { key: 'nodate', label: 'Sans date', order: 4 };
  const diffDays = getDiffDays(task.dueDate);
  if (diffDays < 0) return { key: 'overdue', label: 'En retard', order: 0 };
  if (diffDays === 0) return { key: 'today', label: 'Aujourd’hui', order: 1 };
  if (diffDays <= 7) return { key: 'week', label: 'Cette semaine', order: 2 };
  return { key: 'later', label: 'À venir', order: 3 };
}

function formatTaskCountdown(
  dueDate: string | null | undefined,
  isDone: boolean
): { text: string; tone: 'overdue' | 'urgent' | 'normal' } | null {
  if (!dueDate) return null;
  if (isDone) return { text: dueDate, tone: 'normal' };
  const diff = getDiffDays(dueDate);
  if (diff < 0) {
    return { text: `Retard ${Math.abs(diff)}j`, tone: 'overdue' };
  }
  if (diff === 0) return { text: 'Aujourd’hui', tone: 'urgent' };
  if (diff === 1) return { text: 'J-1 (demain)', tone: 'urgent' };
  if (diff <= 3) return { text: `J-${diff}`, tone: 'urgent' };
  return { text: `J-${diff}`, tone: 'normal' };
}

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  profile,
  subjects,
  tasks,
  sessions,
  templates,
  selectedSubjectFilter,
  onSubjectFilterChange,
  externalNewTaskSignal,
}) => {
  const [viewMode, setViewMode] = useState<'list' | 'kanban'>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | TaskPriority>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | TaskType>('ALL');
  const [deadlineFilter, setDeadlineFilter] = useState<DeadlineFilter>('ALL');
  const [showTemplatesPanel, setShowTemplatesPanel] = useState(false);

  // Quick Add Inline State
  const [quickTitle, setQuickTitle] = useState('');
  const [quickSubjectId, setQuickSubjectId] = useState('');
  const [quickDueDate, setQuickDueDate] = useState('');
  const [confirmClearDone, setConfirmClearDone] = useState(false);

  // Subject Modal
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [subjectName, setSubjectName] = useState('');
  const [subjectCoeff, setSubjectCoeff] = useState(2);
  const [subjectTargetAvg, setSubjectTargetAvg] = useState(15);
  const [subjectColor, setSubjectColor] = useState(SOBER_COLORS[0]);
  const [subjectGoalHours, setSubjectGoalHours] = useState(5);

  // Task Modal
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<StudyTask | null>(null);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskSubjectId, setTaskSubjectId] = useState('');
  const [taskType, setTaskType] = useState<TaskType>('HOMEWORK');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('MEDIUM');
  const [taskStatus, setTaskStatus] = useState<TaskStatus>('TODO');
  const [taskDueDate, setTaskDueDate] = useState('');
  const [taskMinutes, setTaskMinutes] = useState(45);

  // New Template Modal
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [tplTitle, setTplTitle] = useState('');
  const [tplCategory, setTplCategory] = useState('Méthodologie');
  const [tplDesc, setTplDesc] = useState('');
  const [tplTasksText, setTplTasksText] = useState(
    'Relire le cours magistral\nFaire la fiche de synthèse\nRésoudre les exercices types'
  );
  const [tplPublic, setTplPublic] = useState(true);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);

  React.useEffect(() => {
    if (externalNewTaskSignal > 0) {
      openNewTaskModal();
    }
  }, [externalNewTaskSignal]);

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

  const openNewSubjectModal = (sub?: Subject) => {
    if (sub) {
      setEditingSubject(sub);
      setSubjectName(sub.name);
      setSubjectCoeff(sub.coefficient ?? 1);
      setSubjectTargetAvg(sub.targetAverage ?? 15);
      setSubjectColor(sub.color);
      setSubjectGoalHours(sub.weeklyGoalHours);
    } else {
      setEditingSubject(null);
      setSubjectName('');
      setSubjectCoeff(2);
      setSubjectTargetAvg(15);
      setSubjectColor(SOBER_COLORS[0]);
      setSubjectGoalHours(5);
    }
    setSubjectModalOpen(true);
  };

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjectName.trim()) return;
    if (editingSubject) {
      await dbService.updateSubject(profile.userId, editingSubject.id, {
        name: subjectName,
        coefficient: subjectCoeff,
        targetAverage: subjectTargetAvg,
        color: subjectColor,
        weeklyGoalHours: subjectGoalHours,
      });
      notify(`Matière mise à jour : ${subjectName}`);
    } else {
      await dbService.createSubject(profile.userId, {
        name: subjectName,
        coefficient: subjectCoeff,
        targetAverage: subjectTargetAvg,
        color: subjectColor,
        weeklyGoalHours: subjectGoalHours,
      });
      notify(`Matière créée : ${subjectName}`);
    }
    setSubjectModalOpen(false);
  };

  const handleDuplicateSubject = async (sub: Subject) => {
    await dbService.duplicateSubject(profile.userId, sub);
    notify(`Matière dupliquée : ${sub.name}`);
  };

  const openNewTaskModal = (task?: StudyTask) => {
    if (task) {
      setEditingTask(task);
      setTaskTitle(task.title);
      setTaskDesc(task.description || '');
      setTaskSubjectId(task.subjectId || '');
      setTaskType(task.type || 'HOMEWORK');
      setTaskPriority(task.priority);
      setTaskStatus(task.status);
      setTaskDueDate(task.dueDate || '');
      setTaskMinutes(task.estimatedMinutes);
    } else {
      setEditingTask(null);
      setTaskTitle('');
      setTaskDesc('');
      setTaskSubjectId(selectedSubjectFilter || '');
      setTaskType('HOMEWORK');
      setTaskPriority('MEDIUM');
      setTaskStatus('TODO');
      setTaskDueDate('');
      setTaskMinutes(45);
    }
    setTaskModalOpen(true);
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    if (editingTask) {
      await dbService.updateTask(profile, editingTask, {
        title: taskTitle,
        description: taskDesc,
        subjectId: taskSubjectId || null,
        type: taskType,
        priority: taskPriority,
        status: taskStatus,
        dueDate: taskDueDate || null,
        estimatedMinutes: taskMinutes,
      });
      notify('Devoir / tâche mis à jour.');
    } else {
      await dbService.createTask(profile.userId, {
        title: taskTitle,
        description: taskDesc,
        subjectId: taskSubjectId || null,
        type: taskType,
        priority: taskPriority,
        status: taskStatus,
        dueDate: taskDueDate || null,
        estimatedMinutes: taskMinutes,
      });
      notify('Devoir / tâche ajouté.');
    }
    setTaskModalOpen(false);
  };

  const handleQuickAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    await dbService.createTask(profile.userId, {
      title: quickTitle.trim(),
      description: '',
      subjectId: quickSubjectId || selectedSubjectFilter || null,
      type: 'HOMEWORK',
      priority: 'MEDIUM',
      status: 'TODO',
      dueDate: quickDueDate || null,
      estimatedMinutes: 30,
    });
    setQuickTitle('');
    notify('Tâche ajoutée rapidement.');
  };

  const handleDuplicateTask = async (task: StudyTask) => {
    await dbService.duplicateTask(profile.userId, task);
    notify(`Tâche dupliquée : ${task.title}`);
  };

  const completedTasks = useMemo(() => tasks.filter((t) => t.status === 'DONE'), [tasks]);

  const handleClearCompleted = async () => {
    if (completedTasks.length === 0) return;
    const count = await dbService.clearCompletedTasks(profile.userId, completedTasks);
    setConfirmClearDone(false);
    notify(`${count} tâche${count > 1 ? 's' : ''} terminée${count > 1 ? 's' : ''} nettoyée${count > 1 ? 's' : ''}.`);
  };

  const moveTaskStatus = async (task: StudyTask, nextStatus: TaskStatus) => {
    if (task.status === nextStatus) return;
    await dbService.updateTask(profile, task, { status: nextStatus });
  };

  const handlePostponeTomorrow = async (task: StudyTask) => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    await dbService.updateTask(profile, task, { dueDate: tomorrow });
    notify(`Échéance reportée à demain (${tomorrow}).`);
  };

  const handleCloneTemplate = async (tpl: StudyTemplate) => {
    await dbService.cloneTemplate(profile.userId, tpl);
    notify(`Modèle « ${tpl.title} » cloné (${tpl.tasksPreset.length} étapes créées).`);
    setShowTemplatesPanel(false);
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplTitle.trim()) return;
    const lines = tplTasksText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 20);
    await dbService.createTemplate(profile, {
      title: tplTitle,
      category: tplCategory,
      description: tplDesc || `Modèle structuré pour ${tplTitle}`,
      isPublic: tplPublic,
      subjectPreset: {
        name: tplTitle.trim(),
        color: '#C96442',
        weeklyGoalHours: 5,
        coefficient: 2,
        targetAverage: 15,
      },
      tasksPreset: lines.map((line) => ({
        title: line,
        type: 'REVISION',
        priority: 'MEDIUM',
        estimatedMinutes: 45,
      })),
    });
    notify(
      tplPublic && profile.role === 'STUDENT'
        ? 'Modèle soumis pour validation par un modérateur.'
        : 'Modèle enregistré.'
    );
    setTemplateModalOpen(false);
    setTplTitle('');
    setTplDesc('');
  };

  const weeklyHoursBySubject = useMemo(() => {
    const startOfWeek = new Date();
    const day = startOfWeek.getDay();
    const diff = day === 0 ? 6 : day - 1;
    startOfWeek.setDate(startOfWeek.getDate() - diff);
    startOfWeek.setHours(0, 0, 0, 0);
    const cutoff = startOfWeek.getTime();

    const map = new Map<string, number>();
    sessions
      .filter((s) => s.startedAt >= cutoff && s.subjectId)
      .forEach((s) => {
        const key = s.subjectId as string;
        map.set(key, (map.get(key) || 0) + s.durationMinutes / 60);
      });
    return map;
  }, [sessions]);

  const subjectMap = useMemo(() => {
    const m = new Map<string, Subject>();
    subjects.forEach((s) => m.set(s.id, s));
    return m;
  }, [subjects]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((t) => {
      if (selectedSubjectFilter && t.subjectId !== selectedSubjectFilter) return false;
      if (priorityFilter !== 'ALL' && t.priority !== priorityFilter) return false;
      if (typeFilter !== 'ALL' && (t.type || 'HOMEWORK') !== typeFilter) return false;

      if (deadlineFilter === 'ACTIVE' && t.status === 'DONE') return false;
      if (deadlineFilter === 'TODAY') {
        if (t.status === 'DONE' || !t.dueDate || getDiffDays(t.dueDate) !== 0) return false;
      }
      if (deadlineFilter === 'WEEK') {
        if (t.status === 'DONE' || !t.dueDate) return false;
        const diff = getDiffDays(t.dueDate);
        if (diff < 0 || diff > 7) return false;
      }
      if (deadlineFilter === 'OVERDUE') {
        if (t.status === 'DONE' || !t.dueDate || getDiffDays(t.dueDate) >= 0) return false;
      }

      if (q && !t.title.toLowerCase().includes(q) && !(t.description || '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [tasks, selectedSubjectFilter, priorityFilter, typeFilter, deadlineFilter, searchQuery]);

  const groupedByDeadline = useMemo(() => {
    const buckets = new Map<string, { label: string; order: number; items: StudyTask[] }>();
    filteredTasks.forEach((task) => {
      const b = getDeadlineBucket(task);
      const entry = buckets.get(b.key) || { label: b.label, order: b.order, items: [] };
      entry.items.push(task);
      buckets.set(b.key, entry);
    });
    const list = Array.from(buckets.entries()).map(([key, val]) => {
      val.items.sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
      return { key, ...val };
    });
    list.sort((a, b) => a.order - b.order);
    return list;
  }, [filteredTasks]);

  const visibleTemplates = useMemo(() => {
    return templates.filter(
      (t) => t.moderationStatus === 'APPROVED' || t.authorId === profile.userId || profile.role !== 'STUDENT'
    );
  }, [templates, profile]);

  return (
    <div className="space-y-8">
      {feedback && (
        <div className="px-4 py-2.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <Check size={14} /> {feedback}
        </div>
      )}

      {/* Editorial Page Header */}
      <header className="pb-5 border-b border-[var(--border)] flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text)]">
            Devoirs & Matières
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Organisez vos matières, échéances d’examens et plans de révision
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTemplatesPanel(!showTemplatesPanel)}
            className="px-3 py-1.5 rounded-md text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <BookOpen size={13} /> Modèles ({visibleTemplates.length})
          </button>
          <button
            type="button"
            onClick={() => openNewSubjectModal()}
            className="px-3 py-1.5 rounded-md text-xs font-medium border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-[var(--text)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus size={13} /> Matière
          </button>
          <button
            type="button"
            onClick={() => openNewTaskModal()}
            className="px-3.5 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus size={14} /> Ajouter un devoir
          </button>
        </div>
      </header>

      {/* Subjects Overview */}
      <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[var(--text)]">
              Matières & Objectifs hebdomadaires
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Cliquez sur une matière pour filtrer vos devoirs et examens
            </p>
          </div>
          {selectedSubjectFilter && (
            <button
              type="button"
              onClick={() => onSubjectFilterChange('')}
              className="text-xs text-[var(--accent)] hover:underline cursor-pointer"
            >
              Afficher toutes les matières
            </button>
          )}
        </div>

        {subjects.length === 0 ? (
          <div className="py-6 text-center border border-dashed border-[var(--border)] rounded-md space-y-2">
            <p className="text-xs text-[var(--text-muted)]">
              Aucune matière enregistrée. Créez une matière ou clonez un modèle de révision prêt à l’emploi.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {subjects.map((sub) => {
              const loggedHours = weeklyHoursBySubject.get(sub.id) || 0;
              const pct = Math.min(100, Math.round((loggedHours / Math.max(0.5, sub.weeklyGoalHours)) * 100));
              const isSelected = selectedSubjectFilter === sub.id;
              return (
                <div
                  key={sub.id}
                  onClick={() => onSubjectFilterChange(isSelected ? '' : sub.id)}
                  className={`p-4 rounded-md border transition-colors cursor-pointer space-y-2.5 ${
                    isSelected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border)] hover:bg-[var(--surface-muted)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: sub.color }} />
                      <span className="text-sm font-semibold text-[var(--text)] truncate">
                        {sub.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <span className="font-mono tabular-nums text-[11px] text-[var(--text-muted)] mr-1">
                        Coeff. {sub.coefficient ?? 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDuplicateSubject(sub)}
                        title="Dupliquer la matière"
                        aria-label="Dupliquer la matière"
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                      >
                        <Copy size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => openNewSubjectModal(sub)}
                        aria-label="Modifier la matière"
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                      >
                        <Edit3 size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => dbService.deleteSubject(profile.userId, sub.id, sub.name)}
                        aria-label="Supprimer la matière"
                        className="p-1 text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                      <span>
                        {loggedHours.toFixed(1)}h / {sub.weeklyGoalHours}h · Obj. {sub.targetAverage ?? 15}/20
                      </span>
                      <span>{pct}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--surface-muted)] overflow-hidden">
                      <div className="h-full transition-all" style={{ width: `${pct}%`, backgroundColor: sub.color }} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Templates Drawer / Section */}
      {showTemplatesPanel && (
        <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
            <div>
              <h3 className="font-display text-sm font-semibold text-[var(--text)]">
                Modèles d’organisation prêts à l’emploi
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Clonez un modèle pour créer sa matière et sa liste de révisions en un clic.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {(profile.role === 'ADMIN' || profile.role === 'MODERATOR') && visibleTemplates.length === 0 && (
                <button
                  type="button"
                  onClick={() => dbService.seedDefaultTemplates(profile)}
                  className="px-3 py-1.5 rounded-md text-xs font-medium border border-[var(--border)] hover:bg-[var(--surface-muted)] cursor-pointer"
                >
                  Initialiser les 3 modèles étudiants
                </button>
              )}
              <button
                type="button"
                onClick={() => setTemplateModalOpen(true)}
                className="px-3 py-1.5 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white cursor-pointer"
              >
                Créer un modèle
              </button>
            </div>
          </div>

          {visibleTemplates.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-4 text-center">
              Aucun modèle disponible pour le moment. Créez le premier modèle pour votre filière.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {visibleTemplates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="p-4 rounded-md border border-[var(--border)] flex flex-col justify-between space-y-3"
                >
                  <div className="space-y-1.5">
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {tpl.category} · {tpl.tasksPreset.length} étapes ·{' '}
                      {tpl.moderationStatus === 'APPROVED' ? 'Approuvé' : tpl.moderationStatus}
                    </p>
                    <h4 className="font-display text-sm font-semibold text-[var(--text)]">
                      {tpl.title}
                    </h4>
                    <p className="text-xs text-[var(--text-muted)] leading-relaxed">{tpl.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCloneTemplate(tpl)}
                    className="w-full py-2 px-3 rounded-md text-xs font-semibold border border-[var(--border)] hover:bg-[var(--surface-muted)] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Copy size={13} /> Cloner ce modèle
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Tasks Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
          <div className="relative flex-1 max-w-xs">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher un devoir, examen..."
              className="w-full pl-9 pr-3 py-2 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'ALL' | TaskType)}
            className="px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)]"
          >
            <option value="ALL">Tous types</option>
            <option value="HOMEWORK">Devoir</option>
            <option value="EXAM">Examen / DS</option>
            <option value="REVISION">Révision</option>
            <option value="PROJECT">Projet</option>
          </select>

          <select
            value={selectedSubjectFilter}
            onChange={(e) => onSubjectFilterChange(e.target.value)}
            className="px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)]"
          >
            <option value="">Toutes les matières</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'ALL' | TaskPriority)}
            className="px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)]"
          >
            <option value="ALL">Toutes priorités</option>
            <option value="HIGH">Priorité haute</option>
            <option value="MEDIUM">Priorité moyenne</option>
            <option value="LOW">Priorité basse</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {completedTasks.length > 0 && (
            confirmClearDone ? (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs">
                <button
                  type="button"
                  onClick={handleClearCompleted}
                  className="font-semibold text-red-700 dark:text-red-300 hover:underline cursor-pointer"
                >
                  Confirmer ({completedTasks.length})
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearDone(false)}
                  className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  Annuler
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearDone(true)}
                className="px-3 py-2 rounded-md text-xs font-medium border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer whitespace-nowrap"
              >
                Nettoyer terminées ({completedTasks.length})
              </button>
            )
          )}

          <div className="inline-flex items-center p-0.5 rounded-md bg-[var(--surface-muted)]">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3 py-1 rounded text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                viewMode === 'list'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text)] font-medium'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <List size={13} /> Échéances
            </button>
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`px-3 py-1 rounded text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                viewMode === 'kanban'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text)] font-medium'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <Kanban size={13} /> Kanban
            </button>
          </div>
        </div>
      </div>

      {/* Deadline Filter Tabs + Inline Quick Add */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {([
            { id: 'ALL', label: 'Toutes' },
            { id: 'ACTIVE', label: 'Actives' },
            { id: 'TODAY', label: 'Aujourd’hui' },
            { id: 'WEEK', label: '7 jours' },
            { id: 'OVERDUE', label: 'En retard' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setDeadlineFilter(tab.id)}
              className={`px-2.5 py-1 rounded-md text-xs transition-colors cursor-pointer ${
                deadlineFilter === tab.id
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)] font-medium'
                  : 'bg-[var(--surface-muted)] text-[var(--text-secondary)] hover:text-[var(--text)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleQuickAddTask} className="flex flex-wrap items-center gap-1.5 flex-1 max-w-2xl">
          <input
            type="text"
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            placeholder="Ajout rapide : ex. Relire TD2..."
            className="flex-1 min-w-[180px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
          />
          <select
            value={quickSubjectId}
            onChange={(e) => setQuickSubjectId(e.target.value)}
            className="px-2.5 py-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)]"
          >
            <option value="">Matière</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={quickDueDate}
            onChange={(e) => setQuickDueDate(e.target.value)}
            aria-label="Date d'échéance rapide"
            className="px-2.5 py-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] font-mono tabular-nums text-xs text-[var(--text)]"
          />
          <button
            type="submit"
            disabled={!quickTitle.trim()}
            className="px-3 py-1.5 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-45 text-white cursor-pointer whitespace-nowrap"
          >
            Ajouter
          </button>
        </form>
      </div>

      {/* Deadline-Grouped List View or Kanban */}
      {viewMode === 'list' ? (
        filteredTasks.length === 0 ? (
          <div className="p-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-center space-y-3">
            <p className="text-sm font-medium text-[var(--text)]">
              Aucun devoir, examen ou tâche pour ces critères.
            </p>
            <button
              type="button"
              onClick={() => openNewTaskModal()}
              className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white cursor-pointer"
            >
              Ajouter un devoir ou examen
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {groupedByDeadline.map((group) => (
              <section
                key={group.key}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden"
              >
                <div className="px-5 py-3 border-b border-[var(--border)] bg-[var(--surface-muted)] flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-[var(--text)]">{group.label}</h3>
                  <span className="font-mono tabular-nums text-xs text-[var(--text-muted)]">
                    {group.items.length}
                  </span>
                </div>
                <div className="divide-y divide-[var(--border)]">
                  {group.items.map((task) => {
                    const sub = task.subjectId ? subjectMap.get(task.subjectId) : null;
                    const isDone = task.status === 'DONE';
                    const countdown = formatTaskCountdown(task.dueDate, isDone);
                    return (
                      <div
                        key={task.id}
                        className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-[var(--surface-muted)] text-xs"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => moveTaskStatus(task, isDone ? 'TODO' : 'DONE')}
                            title={isDone ? 'Rouvrir' : 'Marquer comme terminé'}
                            className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                              isDone
                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                : 'border-[var(--border)] text-transparent hover:text-[var(--accent)] hover:border-[var(--accent)]'
                            }`}
                          >
                            <CheckCircle2 size={13} />
                          </button>
                          <div className="min-w-0">
                            <p
                              className={`font-medium truncate ${
                                isDone
                                  ? 'line-through text-[var(--text-muted)]'
                                  : 'text-[var(--text)]'
                              }`}
                            >
                              {task.title}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              {TYPE_LABELS[task.type || 'HOMEWORK']} · {sub ? sub.name : 'Général'} · Priorité{' '}
                              {task.priority === 'HIGH' ? 'Haute' : task.priority === 'MEDIUM' ? 'Moyenne' : 'Basse'} ·{' '}
                              <span className="font-mono tabular-nums">{task.estimatedMinutes} min</span>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          {countdown && (
                            <span
                              className={`font-mono tabular-nums text-[11px] px-2 py-0.5 rounded border ${
                                countdown.tone === 'overdue'
                                  ? 'border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 font-semibold'
                                  : countdown.tone === 'urgent'
                                  ? 'border-amber-300 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 font-semibold'
                                  : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-muted)]'
                              }`}
                              title={task.dueDate || undefined}
                            >
                              {countdown.text}
                            </span>
                          )}
                          <select
                            value={task.status}
                            onChange={(e) => moveTaskStatus(task, e.target.value as TaskStatus)}
                            className="px-2 py-1 rounded border border-[var(--border)] bg-[var(--surface-muted)] text-xs text-[var(--text)]"
                          >
                            {COLUMNS.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                          {!isDone && (
                            <button
                              type="button"
                              onClick={() => handlePostponeTomorrow(task)}
                              title="Reporter l’échéance à demain"
                              className="px-2 py-1 rounded border border-[var(--border)] text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-muted)] cursor-pointer whitespace-nowrap"
                            >
                              Demain
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDuplicateTask(task)}
                            title="Dupliquer la tâche"
                            aria-label="Dupliquer la tâche"
                            className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                          >
                            <Copy size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => openNewTaskModal(task)}
                            aria-label="Modifier"
                            className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => dbService.deleteTask(profile.userId, task)}
                            aria-label="Supprimer"
                            className="p-1 text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {COLUMNS.map((col, colIndex) => {
            const colTasks = filteredTasks.filter((t) => t.status === col.id);
            return (
              <div
                key={col.id}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  const found = tasks.find((t) => t.id === draggedTaskId);
                  if (found) moveTaskStatus(found, col.id);
                  setDraggedTaskId(null);
                }}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] flex flex-col min-h-[340px]"
              >
                <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--text)]">{col.label}</span>
                  <span className="font-mono tabular-nums text-xs text-[var(--text-muted)]">
                    {colTasks.length}
                  </span>
                </div>

                <div className="p-3 space-y-2.5 flex-1">
                  {colTasks.length === 0 ? (
                    <p className="text-[11px] text-[var(--text-muted)] text-center py-8">Aucun élément</p>
                  ) : (
                    colTasks.map((task) => {
                      const sub = task.subjectId ? subjectMap.get(task.subjectId) : null;
                      const countdown = formatTaskCountdown(task.dueDate, task.status === 'DONE');
                      return (
                        <div
                          key={task.id}
                          draggable
                          onDragStart={() => setDraggedTaskId(task.id)}
                          className="p-3.5 rounded-md border border-[var(--border)] bg-[var(--surface)] space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-semibold text-[var(--text)] leading-snug">
                              {task.title}
                            </p>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleDuplicateTask(task)}
                                aria-label="Dupliquer"
                                title="Dupliquer"
                                className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                              >
                                <Copy size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() => openNewTaskModal(task)}
                                aria-label="Modifier"
                                className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                              >
                                <Edit3 size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() => dbService.deleteTask(profile.userId, task)}
                                aria-label="Supprimer"
                                className="p-1 text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-[var(--text-muted)]">
                            <span>
                              {TYPE_LABELS[task.type || 'HOMEWORK']} · {sub ? sub.name : 'Général'} ·{' '}
                              <span className="font-mono tabular-nums">{task.estimatedMinutes}m</span>
                            </span>
                            {countdown && (
                              <span
                                className={`font-mono tabular-nums px-1.5 py-0.5 rounded border ${
                                  countdown.tone === 'overdue'
                                    ? 'border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 font-semibold'
                                    : countdown.tone === 'urgent'
                                    ? 'border-amber-300 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 font-semibold'
                                    : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-muted)]'
                                }`}
                              >
                                {countdown.text}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center justify-between pt-2 border-t border-[var(--border)]">
                            <button
                              type="button"
                              disabled={colIndex === 0}
                              onClick={() => moveTaskStatus(task, COLUMNS[colIndex - 1].id)}
                              className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] disabled:opacity-30 inline-flex items-center gap-0.5 cursor-pointer"
                            >
                              <ChevronLeft size={12} /> Reculer
                            </button>
                            <button
                              type="button"
                              disabled={colIndex === COLUMNS.length - 1}
                              onClick={() => moveTaskStatus(task, COLUMNS[colIndex + 1].id)}
                              className="text-[11px] font-medium text-[var(--accent-ink)] hover:underline disabled:opacity-30 inline-flex items-center gap-0.5 cursor-pointer"
                            >
                              Avancer <ChevronRight size={12} />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Subject Modal */}
      {subjectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" role="dialog" aria-modal="true">
          <div className="w-full max-w-md bg-[var(--surface)] border border-[var(--border)] rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[var(--text)]">
                {editingSubject ? 'Modifier la matière' : 'Nouvelle matière'}
              </h3>
              <button type="button" onClick={() => setSubjectModalOpen(false)} className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveSubject} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1">Nom de la matière</label>
                <input
                  type="text"
                  required
                  value={subjectName}
                  onChange={(e) => setSubjectName(e.target.value)}
                  placeholder="Ex. Analyse numérique"
                  className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Coefficient</label>
                  <input
                    type="number"
                    min={0.5}
                    max={20}
                    step={0.5}
                    value={subjectCoeff}
                    onChange={(e) => setSubjectCoeff(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono tabular-nums text-sm text-[var(--text)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Objectif (/20)</label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    step={0.5}
                    value={subjectTargetAvg}
                    onChange={(e) => setSubjectTargetAvg(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono tabular-nums text-sm text-[var(--text)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Heures / sem.</label>
                  <input
                    type="number"
                    min={0.5}
                    max={100}
                    step={0.5}
                    value={subjectGoalHours}
                    onChange={(e) => setSubjectGoalHours(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono tabular-nums text-sm text-[var(--text)]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5">Repère couleur</label>
                <div className="flex items-center gap-2">
                  {SOBER_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setSubjectColor(c)}
                      className={`w-7 h-7 rounded-md border-2 cursor-pointer ${
                        subjectColor === c ? 'border-[var(--text)]' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => setSubjectModalOpen(false)}
                  className="px-3.5 py-2 rounded-md text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white cursor-pointer"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Task Modal */}
      {taskModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg bg-[var(--surface)] border border-[var(--border)] rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[var(--text)]">
                {editingTask ? 'Modifier l’élément' : 'Nouveau devoir, examen ou tâche'}
              </h3>
              <button type="button" onClick={() => setTaskModalOpen(false)} className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveTask} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1">Titre</label>
                <input
                  type="text"
                  required
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="Ex. DM n°3 d’algèbre ou Réviser le chapitre 4"
                  className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Type</label>
                  <select
                    value={taskType}
                    onChange={(e) => setTaskType(e.target.value as TaskType)}
                    className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
                  >
                    <option value="HOMEWORK">Devoir / DM</option>
                    <option value="EXAM">Examen / DS / Contrôle</option>
                    <option value="REVISION">Révision</option>
                    <option value="PROJECT">Projet / Exposé</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">Matière</label>
                  <select
                    value={taskSubjectId}
                    onChange={(e) => setTaskSubjectId(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
                  >
                    <option value="">Général (sans matière)</option>
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">Priorité</label>
                  <select
                    value={taskPriority}
                    onChange={(e) => setTaskPriority(e.target.value as TaskPriority)}
                    className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
                  >
                    <option value="HIGH">Haute</option>
                    <option value="MEDIUM">Moyenne</option>
                    <option value="LOW">Basse</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">Statut</label>
                  <select
                    value={taskStatus}
                    onChange={(e) => setTaskStatus(e.target.value as TaskStatus)}
                    className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
                  >
                    {COLUMNS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">Échéance</label>
                  <input
                    type="date"
                    value={taskDueDate}
                    onChange={(e) => setTaskDueDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono tabular-nums text-xs text-[var(--text)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">Durée estimée (min)</label>
                  <input
                    type="number"
                    min={5}
                    max={1440}
                    value={taskMinutes}
                    onChange={(e) => setTaskMinutes(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono tabular-nums text-xs text-[var(--text)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Consignes / Notes (optionnel)</label>
                <textarea
                  rows={2}
                  value={taskDesc}
                  onChange={(e) => setTaskDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)] resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => setTaskModalOpen(false)}
                  className="px-3.5 py-2 rounded-md text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white cursor-pointer"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Template Modal */}
      {templateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg bg-[var(--surface)] border border-[var(--border)] rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[var(--text)]">Nouveau modèle de révision</h3>
              <button type="button" onClick={() => setTemplateModalOpen(false)} className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveTemplate} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Titre du modèle</label>
                  <input
                    type="text"
                    required
                    value={tplTitle}
                    onChange={(e) => setTplTitle(e.target.value)}
                    placeholder="Ex. Révision Partiel Droit"
                    className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Catégorie</label>
                  <input
                    type="text"
                    required
                    value={tplCategory}
                    onChange={(e) => setTplCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Description</label>
                <input
                  type="text"
                  value={tplDesc}
                  onChange={(e) => setTplDesc(e.target.value)}
                  placeholder="Objectif et périmètre du modèle"
                  className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Étapes incluses (une par ligne)</label>
                <textarea
                  rows={4}
                  value={tplTasksText}
                  onChange={(e) => setTplTasksText(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-[var(--text-muted)] cursor-pointer">
                <input type="checkbox" checked={tplPublic} onChange={(e) => setTplPublic(e.target.checked)} className="accent-[var(--accent)]" />
                Proposer comme modèle partagé (soumis aux modérateurs)
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => setTemplateModalOpen(false)}
                  className="px-3.5 py-2 rounded-md text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white cursor-pointer"
                >
                  Enregistrer le modèle
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
