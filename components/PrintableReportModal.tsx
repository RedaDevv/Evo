import React, { useMemo } from 'react';
import { Printer, X } from 'lucide-react';
import { GradeEntry, Profile, StudySession, StudyTask, Subject } from '../types';

interface PrintableReportModalProps {
  profile: Profile;
  subjects: Subject[];
  grades: GradeEntry[];
  tasks: StudyTask[];
  sessions: StudySession[];
  onClose: () => void;
}

export const PrintableReportModal: React.FC<PrintableReportModalProps> = ({
  profile,
  subjects,
  grades,
  tasks,
  sessions,
  onClose,
}) => {
  const summary = useMemo(() => {
    const bySub = subjects.map((sub) => {
      const subGrades = grades.filter((g) => g.subjectId === sub.id);
      let wSum = 0;
      let wTotal = 0;
      subGrades.forEach((g) => {
        wSum += (g.score / g.maxScore) * 20 * g.coefficient;
        wTotal += g.coefficient;
      });
      const avg = wTotal > 0 ? wSum / wTotal : null;
      const mins = sessions
        .filter((s) => s.subjectId === sub.id)
        .reduce((a, s) => a + s.durationMinutes, 0);
      const doneTasks = tasks.filter((t) => t.subjectId === sub.id && t.status === 'DONE').length;
      return { sub, avg, count: subGrades.length, hours: mins / 60, doneTasks };
    });

    let gWeighted = 0;
    let gCoeff = 0;
    bySub.forEach((row) => {
      if (row.avg !== null) {
        gWeighted += row.avg * row.sub.coefficient;
        gCoeff += row.sub.coefficient;
      }
    });
    const generalAvg = gCoeff > 0 ? gWeighted / gCoeff : null;
    const totalHours = sessions.reduce((a, s) => a + s.durationMinutes, 0) / 60;
    return { bySub, generalAvg, totalHours };
  }, [subjects, grades, tasks, sessions]);

  const mention =
    summary.generalAvg === null
      ? 'En attente de notes'
      : summary.generalAvg >= 16
      ? 'Très Bien'
      : summary.generalAvg >= 14
      ? 'Bien'
      : summary.generalAvg >= 12
      ? 'Assez Bien'
      : summary.generalAvg >= 10
      ? 'Validé'
      : 'À consolider';

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-[var(--surface)] text-[var(--text)] border border-[var(--border)] rounded-lg max-w-3xl w-full p-6 sm:p-8 space-y-6 print-surface my-8">
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
              EVO STUDY — Bilan Académique Imprimable
            </p>
            <h2 className="font-display text-xl font-bold mt-0.5 text-[var(--text)]">{profile.fullName}</h2>
            <p className="text-xs text-[var(--text-muted)]">
              {profile.schoolLevel || 'Parcours étudiant'} · Édité le{' '}
              {new Date().toLocaleDateString('fr-FR', { dateStyle: 'long' })}
            </p>
          </div>
          <div className="flex items-center gap-2 print-hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer size={14} /> Imprimer / PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-md border border-[var(--border)] text-[var(--text)] hover:bg-[var(--surface-muted)] cursor-pointer"
              aria-label="Fermer"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 text-xs">
          <div className="p-3 rounded border border-[var(--border)] bg-[var(--surface-muted)]">
            <p className="text-[var(--text-muted)]">Moyenne générale</p>
            <p className="font-mono tabular-nums text-lg font-bold mt-1 text-[var(--text)]">
              {summary.generalAvg !== null ? `${summary.generalAvg.toFixed(2)} / 20` : '—'}
            </p>
          </div>
          <div className="p-3 rounded border border-[var(--border)] bg-[var(--surface-muted)]">
            <p className="text-[var(--text-muted)]">Appréciation / Mention</p>
            <p className="font-display text-base font-bold mt-1 text-[var(--text)]">{mention}</p>
          </div>
          <div className="p-3 rounded border border-[var(--border)] bg-[var(--surface-muted)]">
            <p className="text-[var(--text-muted)]">Volume Focus cumulé</p>
            <p className="font-mono tabular-nums text-lg font-bold mt-1 text-[var(--text)]">
              {summary.totalHours.toFixed(1)} h
            </p>
          </div>
        </div>

        <div className="overflow-x-auto border border-[var(--border)] rounded-md">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[var(--surface-muted)] border-b border-[var(--border)] text-[var(--text-muted)]">
              <tr>
                <th className="px-3 py-2 font-semibold">Matière</th>
                <th className="px-3 py-2 font-semibold">Coeff.</th>
                <th className="px-3 py-2 font-semibold">Moyenne</th>
                <th className="px-3 py-2 font-semibold">Objectif</th>
                <th className="px-3 py-2 font-semibold">Heures Focus</th>
                <th className="px-3 py-2 font-semibold">Tâches finies</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {summary.bySub.map((row) => (
                <tr key={row.sub.id}>
                  <td className="px-3 py-2 font-medium">{row.sub.name}</td>
                  <td className="px-3 py-2 font-mono tabular-nums">{row.sub.coefficient}</td>
                  <td className="px-3 py-2 font-mono tabular-nums font-semibold">
                    {row.avg !== null ? `${row.avg.toFixed(2)}/20 (${row.count})` : '—'}
                  </td>
                  <td className="px-3 py-2 font-mono tabular-nums">{row.sub.targetAverage}/20</td>
                  <td className="px-3 py-2 font-mono tabular-nums">{row.hours.toFixed(1)} h</td>
                  <td className="px-3 py-2 font-mono tabular-nums">{row.doneTasks}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
