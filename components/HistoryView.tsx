import React, { useMemo, useRef, useState } from 'react';
import { Download, Upload, Save, RotateCcw, Search, CheckCircle2, AlertCircle, Trash2, Printer } from 'lucide-react';
import {
  ActivityLog,
  BackupRecord,
  Flashcard,
  FlashcardDeck,
  GradeEntry,
  Profile,
  StudyNote,
  StudySession,
  StudyTask,
  Subject,
} from '../types';
import { dbService } from '../services/database';
import { isPremiumActive } from '../services/planFeatures';
import { PremiumBadge, PremiumGateCard } from './PremiumGate';
import { PrintableReportModal } from './PrintableReportModal';

interface HistoryViewProps {
  profile: Profile;
  subjects: Subject[];
  grades: GradeEntry[];
  tasks: StudyTask[];
  notes: StudyNote[];
  decks: FlashcardDeck[];
  flashcards: Flashcard[];
  sessions: StudySession[];
  logs: ActivityLog[];
  backups: BackupRecord[];
  onUpgradeBilling?: () => void;
  onRequestDemo?: () => void;
  onActivateCode?: () => void;
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  profile,
  subjects,
  grades,
  tasks,
  notes,
  decks,
  flashcards,
  sessions,
  logs,
  backups,
  onUpgradeBilling,
  onRequestDemo,
  onActivateCode,
}) => {
  const hasPremium = isPremiumActive(profile);
  const [logSearch, setLogSearch] = useState('');
  const [entityFilter, setEntityFilter] = useState('ALL');
  const [backupLabel, setBackupLabel] = useState('');
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const showStatus = (type: 'ok' | 'err', text: string) => {
    setStatusMsg({ type, text });
    setTimeout(() => setStatusMsg(null), 5000);
  };

  const subjectNameMap = useMemo(() => {
    const m = new Map<string, string>();
    subjects.forEach((s) => m.set(s.id, s.name));
    return m;
  }, [subjects]);

  const handleExportJson = () => {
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
    };
    triggerDownload(
      `evo-study-export-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(payload, null, 2),
      'application/json'
    );
    showStatus('ok', 'Export JSON complet téléchargé.');
  };

  const handleExportGradesCsv = () => {
    const headers = ['id', 'subject', 'title', 'score', 'maxScore', 'coefficient', 'period', 'date', 'notes'];
    const rows = grades.map((g) =>
      [
        g.id,
        subjectNameMap.get(g.subjectId) || g.subjectId,
        g.title,
        g.score,
        g.maxScore,
        g.coefficient,
        g.period,
        g.date,
        g.notes || '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    triggerDownload(
      `evo-study-notes-${new Date().toISOString().slice(0, 10)}.csv`,
      [headers.join(','), ...rows].join('\n'),
      'text/csv;charset=utf-8'
    );
    showStatus('ok', 'Export CSV des notes de classe téléchargé.');
  };

  const handleExportTasksCsv = () => {
    const headers = ['id', 'type', 'subject', 'title', 'status', 'priority', 'dueDate', 'estimatedMinutes', 'createdAt'];
    const rows = tasks.map((t) =>
      [
        t.id,
        t.type || 'HOMEWORK',
        t.subjectId ? subjectNameMap.get(t.subjectId) || '' : '',
        t.title,
        t.status,
        t.priority,
        t.dueDate || '',
        t.estimatedMinutes,
        new Date(t.createdAt).toISOString(),
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    triggerDownload(
      `evo-study-devoirs-${new Date().toISOString().slice(0, 10)}.csv`,
      [headers.join(','), ...rows].join('\n'),
      'text/csv;charset=utf-8'
    );
    showStatus('ok', 'Export CSV des devoirs et tâches téléchargé.');
  };

  const handleExportSessionsCsv = () => {
    const headers = ['id', 'subject', 'mode', 'durationMinutes', 'xpEarned', 'startedAt', 'endedAt'];
    const rows = sessions.map((s) =>
      [
        s.id,
        s.subjectId ? subjectNameMap.get(s.subjectId) || '' : '',
        s.mode,
        s.durationMinutes,
        s.xpEarned,
        new Date(s.startedAt).toISOString(),
        new Date(s.endedAt).toISOString(),
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    triggerDownload(
      `evo-study-sessions-${new Date().toISOString().slice(0, 10)}.csv`,
      [headers.join(','), ...rows].join('\n'),
      'text/csv;charset=utf-8'
    );
    showStatus('ok', 'Export CSV des sessions téléchargé.');
  };

  const handleCreateBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await dbService.createBackupSnapshot(
        profile,
        backupLabel || `Sauvegarde du ${new Date().toLocaleDateString('fr-FR')}`,
        { subjects, grades, tasks, notes, decks, flashcards, sessions, existingCount: backups.length }
      );
      setBackupLabel('');
      showStatus('ok', 'Instantané enregistré dans Firestore.');
    } catch (err: any) {
      showStatus('err', err?.message || 'Impossible de créer la sauvegarde.');
    }
  };

  const handleDeleteBackup = async (backupId: string) => {
    try {
      await dbService.deleteBackupSnapshot(profile.userId, backupId);
      showStatus('ok', 'Instantané supprimé.');
    } catch (err: any) {
      showStatus('err', err?.message || 'Impossible de supprimer la sauvegarde.');
    }
  };

  const handleRestoreBackup = async (backup: BackupRecord) => {
    try {
      await dbService.restoreWorkspaceSnapshot(profile.userId, backup.snapshot);
      setConfirmRestoreId(null);
      showStatus('ok', `Sauvegarde « ${backup.label} » restaurée avec succès.`);
    } catch (err: any) {
      showStatus('err', err?.message || 'Erreur lors de la restauration.');
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showStatus('err', 'Fichier trop volumineux (limite 2 Mo).');
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        (!Array.isArray(parsed.subjects) &&
          !Array.isArray(parsed.grades) &&
          !Array.isArray(parsed.tasks) &&
          !Array.isArray(parsed.studyNotes) &&
          !Array.isArray(parsed.flashcardDecks))
      ) {
        throw new Error('Structure JSON non reconnue pour EVO STUDY.');
      }
      await dbService.restoreWorkspaceSnapshot(profile.userId, parsed);
      showStatus('ok', 'Import JSON validé et restauré dans Firestore.');
    } catch (err: any) {
      showStatus('err', err?.message || 'Fichier JSON invalide.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return logs.filter((l) => {
      if (entityFilter !== 'ALL' && l.entityType !== entityFilter) return false;
      if (q && !l.details.toLowerCase().includes(q) && !l.action.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [logs, logSearch, entityFilter]);

  return (
    <div className="space-y-6">
      {statusMsg && (
        <div
          className={`px-4 py-3 rounded-md border text-xs flex items-center gap-2 ${
            statusMsg.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
          }`}
        >
          {statusMsg.type === 'ok' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* Export / Import */}
      <section className="p-6 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold text-[var(--text)]">
            Portabilité · Export & Import
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Téléchargez vos notes de classe, devoirs, fiches et sessions ou importez une archive JSON vérifiée
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportJson}
            className="px-3.5 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download size={14} /> Exporter JSON complet
          </button>
          <button
            type="button"
            onClick={handleExportGradesCsv}
            className="px-3.5 py-2 rounded-md text-xs font-medium border border-[var(--border)] text-[var(--text)] hover:bg-[var(--surface-muted)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download size={14} /> Notes CSV
          </button>
          <button
            type="button"
            onClick={handleExportTasksCsv}
            className="px-3.5 py-2 rounded-md text-xs font-medium border border-[var(--border)] text-[var(--text)] hover:bg-[var(--surface-muted)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download size={14} /> Devoirs CSV
          </button>
          <button
            type="button"
            onClick={handleExportSessionsCsv}
            className="px-3.5 py-2 rounded-md text-xs font-medium border border-[var(--border)] text-[var(--text)] hover:bg-[var(--surface-muted)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download size={14} /> Sessions CSV
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3.5 py-2 rounded-md text-xs font-medium border border-[var(--border)] text-[var(--text)] hover:bg-[var(--surface-muted)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Upload size={14} /> Importer JSON
          </button>
          <button
            type="button"
            onClick={() => setReportModalOpen(true)}
            className="px-3.5 py-2 rounded-md text-xs font-semibold border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-ink)] hover:opacity-90 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer size={14} /> Bilan scolaire imprimable (PDF)
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>
      </section>

      {/* Firestore Snapshots */}
      <section className="p-6 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-display text-base font-semibold text-[var(--text)]">
                Sauvegardes Cloud Firestore
              </h3>
              <span className="font-mono tabular-nums text-[11px] px-2 py-0.5 rounded bg-[var(--surface-muted)] text-[var(--text-muted)]">
                {backups.length} · Illimité
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Instantanés datés restaurables en un clic
            </p>
          </div>
          <form onSubmit={handleCreateBackup} className="flex items-center gap-2">
            <input
              type="text"
              value={backupLabel}
              onChange={(e) => setBackupLabel(e.target.value)}
              placeholder="Libellé de sauvegarde..."
              className="px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
            />
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-40 text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Save size={13} /> Créer un instantané
            </button>
          </form>
        </div>

        {backups.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] py-4 text-center border border-dashed border-[var(--border)] rounded-md">
            Aucune sauvegarde créée pour le moment.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-md">
            {backups.map((b) => (
              <div key={b.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold text-[var(--text)]">{b.label}</p>
                  <p className="font-mono tabular-nums text-[11px] text-[var(--text-muted)]">
                    {new Date(b.createdAt).toLocaleString('fr-FR')} · {b.counts.subjects} matières ·{' '}
                    {b.counts.grades} notes · {b.counts.tasks} devoirs · {b.counts.notes} fiches ·{' '}
                    {b.counts.flashcards} cartes
                  </p>
                </div>
                {confirmRestoreId === b.id ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleRestoreBackup(b)}
                      className="px-3 py-1.5 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white cursor-pointer"
                    >
                      Confirmer
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRestoreId(null)}
                      className="px-3 py-1.5 rounded-md text-xs border border-[var(--border)] text-[var(--text)] cursor-pointer"
                    >
                      Annuler
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmRestoreId(b.id)}
                      className="px-3 py-1.5 rounded-md text-xs font-medium border border-[var(--border)] text-[var(--text)] hover:bg-[var(--surface-muted)] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw size={13} /> Restaurer
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteBackup(b.id)}
                      aria-label="Supprimer l'instantané"
                      className="p-1.5 rounded-md border border-[var(--border)] text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Activity Logs */}
      <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-base font-semibold text-[var(--text)]">
            Journal d’activité
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Filtrer l’historique..."
                className="pl-8 pr-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
              />
            </div>
            <select
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value)}
              className="px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
            >
              <option value="ALL">Toutes entités</option>
              <option value="grades">Notes</option>
              <option value="tasks">Devoirs & Tâches</option>
              <option value="studyNotes">Fiches de cours</option>
              <option value="subjects">Matières</option>
              <option value="studySessions">Sessions Focus</option>
              <option value="flashcardDecks">Paquets</option>
              <option value="backups">Sauvegardes</option>
              <option value="profile">Profil</option>
              <option value="demoRequests">Demandes démo</option>
              <option value="payments">Paiements MAD</option>
            </select>
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--text-muted)]">
            Aucun événement enregistré correspondant au filtre.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead>
                <tr className="border-b border-[var(--border)] text-xs font-medium text-[var(--text-muted)]">
                  <th className="py-2.5 px-6">Horodatage</th>
                  <th className="py-2.5 px-6">Action</th>
                  <th className="py-2.5 px-6">Entité</th>
                  <th className="py-2.5 px-6">Détails</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)] text-xs">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[var(--surface-muted)]">
                    <td className="py-2.5 px-6 font-mono tabular-nums text-[var(--text-muted)] whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString('fr-FR')}
                    </td>
                    <td className="py-2.5 px-6 font-mono text-[var(--text)] whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="py-2.5 px-6 text-[var(--text-muted)]">{log.entityType}</td>
                    <td className="py-2.5 px-6 text-[var(--text)]">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {reportModalOpen && (
        <PrintableReportModal
          profile={profile}
          subjects={subjects}
          grades={grades}
          tasks={tasks}
          sessions={sessions}
          onClose={() => setReportModalOpen(false)}
        />
      )}
    </div>
  );
};
