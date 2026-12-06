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
} from 'lucide-react';
import {
  Profile,
  StudySession,
  StudyTask,
  StudyTemplate,
  Subject,
  TaskPriority,
  TaskStatus,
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

const SOBER_COLORS = ['#4F46E5', '#0F766E', '#0369A1', '#B45309', '#475569', '#BE123C'];

const COLUMNS: Array<{ id: TaskStatus; label: string }> = [
  { id: 'TODO', label: 'À faire' },
  { id: 'IN_PROGRESS', label: 'En cours' },
  { id: 'REVIEW', label: 'En révision' },
  { id: 'DONE', label: 'Terminé / Maîtrisé' },
];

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
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | TaskPriority>('ALL');
  const [showTemplatesPanel, setShowTemplatesPanel] = useState(false);

  // Subject Modal
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [subjectName, setSubjectName] = useState('');
  const [subjectColor, setSubjectColor] = useState(SOBER_COLORS[0]);
  const [subjectGoalHours, setSubjectGoalHours] = useState(5);

  // Task Modal
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<StudyTask | null>(null);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskSubjectId, setTaskSubjectId] = useState('');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('MEDIUM');
  const [taskStatus, setTaskStatus] = useState<TaskStatus>('TODO');
  const [taskDueDate, setTaskDueDate] = useState('');
  const [taskMinutes, setTaskMinutes] = useState(45);

  // New Template Modal
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [tplTitle, setTplTitle] = useState('');
  const [tplCategory, setTplCategory] = useState('Méthodologie');
  const [tplDesc, setTplDesc] = useState('');
  const [tplTasksText, setTplTasksText] = useState('Réviser le cours magistral\nFaire une série d’exercices\nCréer les flashcards clés');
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
      setSubjectColor(sub.color);
      setSubjectGoalHours(sub.weeklyGoalHours);
    } else {
      setEditingSubject(null);
      setSubjectName('');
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
        color: subjectColor,
        weeklyGoalHours: subjectGoalHours,
      });
      notify(`Matière mise à jour : ${subjectName}`);
    } else {
      await dbService.createSubject(profile.userId, {
        name: subjectName,
        color: subjectColor,
        weeklyGoalHours: subjectGoalHours,
      });
      notify(`Matière créée : ${subjectName}`);
    }
    setSubjectModalOpen(false);
  };

  const openNewTaskModal = (task?: StudyTask) => {
    if (task) {
      setEditingTask(task);
      setTaskTitle(task.title);
      setTaskDesc(task.description || '');
      setTaskSubjectId(task.subjectId || '');
      setTaskPriority(task.priority);
      setTaskStatus(task.status);
      setTaskDueDate(task.dueDate || '');
      setTaskMinutes(task.estimatedMinutes);
    } else {
      setEditingTask(null);
      setTaskTitle('');
      setTaskDesc('');
      setTaskSubjectId(selectedSubjectFilter || '');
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
        priority: taskPriority,
        status: taskStatus,
        dueDate: taskDueDate || null,
        estimatedMinutes: taskMinutes,
      });
      notify('Tâche mise à jour.');
    } else {
      await dbService.createTask(profile.userId, {
        title: taskTitle,
        description: taskDesc,
        subjectId: taskSubjectId || null,
        priority: taskPriority,
        status: taskStatus,
        dueDate: taskDueDate || null,
        estimatedMinutes: taskMinutes,
      });
      notify('Tâche ajoutée.');
    }
    setTaskModalOpen(false);
  };

  const moveTaskStatus = async (task: StudyTask, nextStatus: TaskStatus) => {
    if (task.status === nextStatus) return;
    await dbService.updateTask(profile, task, { status: nextStatus });
  };

  const handleCloneTemplate = async (tpl: StudyTemplate) => {
    await dbService.cloneTemplate(profile.userId, tpl);
    notify(`Modèle « ${tpl.title} » cloné (${tpl.tasksPreset.length} tâches créées).`);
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
        color: '#4F46E5',
        weeklyGoalHours: 5,
      },
      tasksPreset: lines.map((line) => ({
        title: line,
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

  // Weekly hours per subject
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
      if (q && !t.title.toLowerCase().includes(q) && !(t.description || '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [tasks, selectedSubjectFilter, priorityFilter, searchQuery]);

  const visibleTemplates = useMemo(() => {
    return templates.filter(
      (t) => t.moderationStatus === 'APPROVED' || t.authorId === profile.userId || profile.role !== 'STUDENT'
    );
  }, [templates, profile]);

  return (
    <div className="space-y-6">
      {feedback && (
        <div className="px-4 py-2.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <Check size={14} /> {feedback}
        </div>
      )}

      {/* Subjects Overview */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Matières & Objectifs hebdomadaires
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Cliquez sur une matière pour filtrer vos tâches
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowTemplatesPanel(!showTemplatesPanel)}
              className="px-3 py-1.5 rounded-md text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <BookOpen size={14} /> Modèles ({visibleTemplates.length})
            </button>
            <button
              type="button"
              onClick={() => openNewSubjectModal()}
              className="px-3 py-1.5 rounded-md text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus size={14} /> Nouvelle matière
            </button>
          </div>
        </div>

        {subjects.length === 0 ? (
          <div className="py-6 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-md space-y-2">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Aucune matière enregistrée. Créez une matière ou clonez un modèle prêt à l’emploi.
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
                      ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: sub.color }}
                      />
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {sub.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => openNewSubjectModal(sub)}
                        aria-label="Modifier la matière"
                        className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      >
                        <Edit3 size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => dbService.deleteSubject(profile.userId, sub.id, sub.name)}
                        aria-label="Supprimer la matière"
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      <span>{loggedHours.toFixed(1)}h / {sub.weeklyGoalHours}h cette semaine</span>
                      <span>{pct}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full transition-all"
                        style={{ width: `${pct}%`, backgroundColor: sub.color }}
                      />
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
        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Modèles de projets clonables en un clic
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Clonez un modèle pour créer automatiquement sa matière et sa liste de tâches associées.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {(profile.role === 'ADMIN' || profile.role === 'MODERATOR') && visibleTemplates.length === 0 && (
                <button
                  type="button"
                  onClick={() => dbService.seedDefaultTemplates(profile)}
                  className="px-3 py-1.5 rounded-md text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Initialiser 3 modèles académiques
                </button>
              )}
              <button
                type="button"
                onClick={() => setTemplateModalOpen(true)}
                className="px-3 py-1.5 rounded-md text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
              >
                Créer un modèle
              </button>
            </div>
          </div>

          {visibleTemplates.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
              Aucun modèle disponible pour le moment. Créez le premier modèle pour votre filière.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {visibleTemplates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="p-4 rounded-md border border-slate-200 dark:border-slate-800 flex flex-col justify-between space-y-3"
                >
                  <div className="space-y-1.5">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {tpl.category} · {tpl.tasksPreset.length} tâches ·{' '}
                      {tpl.moderationStatus === 'APPROVED' ? 'Approuvé' : tpl.moderationStatus}
                    </p>
                    <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {tpl.title}
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{tpl.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCloneTemplate(tpl)}
                    className="w-full py-2 px-3 rounded-md text-xs font-semibold border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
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
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filtrer les tâches..."
              className="w-full pl-9 pr-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
          </div>

          <select
            value={selectedSubjectFilter}
            onChange={(e) => onSubjectFilterChange(e.target.value)}
            className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-600"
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
            className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-600"
          >
            <option value="ALL">Toutes priorités</option>
            <option value="HIGH">Priorité haute</option>
            <option value="MEDIUM">Priorité moyenne</option>
            <option value="LOW">Priorité basse</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center p-1 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`px-3 py-1 rounded text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'kanban'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Kanban size={13} /> Kanban
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3 py-1 rounded text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <List size={13} /> Liste
            </button>
          </div>

          <button
            type="button"
            onClick={() => openNewTaskModal()}
            className="px-3.5 py-2 rounded-md text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus size={14} /> Nouvelle tâche
          </button>
        </div>
      </div>

      {/* Kanban or List */}
      {viewMode === 'kanban' ? (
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
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 flex flex-col min-h-[340px]"
              >
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">{col.label}</span>
                  <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                    {colTasks.length}
                  </span>
                </div>

                <div className="p-3 space-y-2.5 flex-1">
                  {colTasks.length === 0 ? (
                    <p className="text-[11px] text-slate-400 dark:text-slate-500 text-center py-8">
                      Aucune tâche
                    </p>
                  ) : (
                    colTasks.map((task) => {
                      const sub = task.subjectId ? subjectMap.get(task.subjectId) : null;
                      return (
                        <div
                          key={task.id}
                          draggable
                          onDragStart={() => setDraggedTaskId(task.id)}
                          className="p-3.5 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                              {task.title}
                            </p>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => openNewTaskModal(task)}
                                aria-label="Modifier"
                                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                              >
                                <Edit3 size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() => dbService.deleteTask(profile.userId, task)}
                                aria-label="Supprimer"
                                className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>

                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {sub ? sub.name : 'Général'} ·{' '}
                            {task.priority === 'HIGH' ? 'Haute' : task.priority === 'MEDIUM' ? 'Moyenne' : 'Basse'} ·{' '}
                            <span className="font-mono tabular-nums">{task.estimatedMinutes}m</span>
                            {task.dueDate ? ` · ${task.dueDate}` : ''}
                          </p>

                          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                            <button
                              type="button"
                              disabled={colIndex === 0}
                              onClick={() => moveTaskStatus(task, COLUMNS[colIndex - 1].id)}
                              className="text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 disabled:opacity-30 inline-flex items-center gap-0.5 cursor-pointer"
                            >
                              <ChevronLeft size={12} /> Reculer
                            </button>
                            <button
                              type="button"
                              disabled={colIndex === COLUMNS.length - 1}
                              onClick={() => moveTaskStatus(task, COLUMNS[colIndex + 1].id)}
                              className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline disabled:opacity-30 inline-flex items-center gap-0.5 cursor-pointer"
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
      ) : (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4">Tâche</th>
                <th className="py-3 px-4">Matière</th>
                <th className="py-3 px-4">Priorité</th>
                <th className="py-3 px-4">Statut</th>
                <th className="py-3 px-4">Échéance</th>
                <th className="py-3 px-4 text-right">Durée</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {filteredTasks.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500 dark:text-slate-400">
                    Aucune tâche ne correspond aux filtres sélectionnés.
                  </td>
                </tr>
              ) : (
                filteredTasks.map((task) => {
                  const sub = task.subjectId ? subjectMap.get(task.subjectId) : null;
                  return (
                    <tr key={task.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">{task.title}</td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{sub ? sub.name : 'Général'}</td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        {task.priority === 'HIGH' ? 'Haute' : task.priority === 'MEDIUM' ? 'Moyenne' : 'Basse'}
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={task.status}
                          onChange={(e) => moveTaskStatus(task, e.target.value as TaskStatus)}
                          className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                        >
                          {COLUMNS.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {task.dueDate || '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {task.estimatedMinutes} min
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => openNewTaskModal(task)}
                          className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer mr-1"
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => dbService.deleteTask(profile.userId, task)}
                          className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Subject Modal */}
      {subjectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60" role="dialog" aria-modal="true">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold">
                {editingSubject ? 'Modifier la matière' : 'Nouvelle matière'}
              </h3>
              <button type="button" onClick={() => setSubjectModalOpen(false)} className="p-1 text-slate-400 cursor-pointer">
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
                  className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Objectif hebdomadaire (heures)</label>
                <input
                  type="number"
                  min={0.5}
                  max={100}
                  step={0.5}
                  value={subjectGoalHours}
                  onChange={(e) => setSubjectGoalHours(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums text-sm"
                />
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
                        subjectColor === c ? 'border-slate-900 dark:border-white' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setSubjectModalOpen(false)}
                  className="px-3.5 py-2 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-md text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold">
                {editingTask ? 'Modifier la tâche' : 'Nouvelle tâche'}
              </h3>
              <button type="button" onClick={() => setTaskModalOpen(false)} className="p-1 text-slate-400 cursor-pointer">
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
                  placeholder="Ex. Terminer la fiche sur les équations différentielles"
                  className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Matière</label>
                  <select
                    value={taskSubjectId}
                    onChange={(e) => setTaskSubjectId(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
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
                    className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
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
                    className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  >
                    {COLUMNS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">Durée estimée (min)</label>
                  <input
                    type="number"
                    min={5}
                    max={1440}
                    value={taskMinutes}
                    onChange={(e) => setTaskMinutes(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Échéance (optionnelle)</label>
                <input
                  type="date"
                  value={taskDueDate}
                  onChange={(e) => setTaskDueDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Notes (optionnel)</label>
                <textarea
                  rows={2}
                  value={taskDesc}
                  onChange={(e) => setTaskDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setTaskModalOpen(false)}
                  className="px-3.5 py-2 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-md text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold">Nouveau modèle de projet</h3>
              <button type="button" onClick={() => setTemplateModalOpen(false)} className="p-1 text-slate-400 cursor-pointer">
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
                    className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Catégorie</label>
                  <input
                    type="text"
                    required
                    value={tplCategory}
                    onChange={(e) => setTplCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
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
                  className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Tâches incluses (une par ligne)</label>
                <textarea
                  rows={4}
                  value={tplTasksText}
                  onChange={(e) => setTplTasksText(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tplPublic}
                  onChange={(e) => setTplPublic(e.target.checked)}
                />
                Proposer comme modèle partagé (soumis aux modérateurs)
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setTemplateModalOpen(false)}
                  className="px-3.5 py-2 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-md text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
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
