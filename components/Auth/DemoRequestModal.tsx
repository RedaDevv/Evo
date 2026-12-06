import React, { useState } from 'react';
import { X, CheckCircle2, AlertCircle, Loader2, Send } from 'lucide-react';
import { dbService } from '../../services/database';

interface DemoRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultEmail?: string;
  defaultName?: string;
}

export const DemoRequestModal: React.FC<DemoRequestModalProps> = ({
  isOpen,
  onClose,
  defaultEmail = '',
  defaultName = '',
}) => {
  const [fullName, setFullName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [schoolOrLevel, setSchoolOrLevel] = useState('');
  const [objective, setObjective] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanSchool = schoolOrLevel.trim();

    if (cleanName.length < 2) {
      setError('Veuillez indiquer votre nom complet (au moins 2 caractères).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Veuillez saisir une adresse e-mail valide.');
      return;
    }
    if (cleanSchool.length < 2) {
      setError('Veuillez préciser votre établissement, niveau ou filière.');
      return;
    }

    setSubmitting(true);
    try {
      const id = await dbService.submitDemoRequest({
        fullName: cleanName,
        email: cleanEmail,
        schoolOrLevel: cleanSchool,
        objective,
      });
      setSubmittedId(id || 'CONFIRMÉE');
    } catch (err: any) {
      setError(
        err?.message?.includes('PERMISSION_DENIED')
          ? 'Impossible d’enregistrer la demande (permissions base de données). Vérifiez la configuration Firestore.'
          : err?.message || 'Erreur lors de l’envoi de votre demande.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setSubmittedId(null);
    setError('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60"
      role="dialog"
      aria-modal="true"
      aria-labelledby="demo-request-title"
    >
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 id="demo-request-title" className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Demander une démo Premium gratuite
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Validation manuelle par un administrateur · Code unique valable 7 jours pour 14 jours d’essai
            </p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Fermer"
            className="p-2 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {submittedId ? (
          <div className="p-6 space-y-5">
            <div className="p-4 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 flex items-start gap-3">
              <CheckCircle2 size={18} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-1 text-sm">
                <p className="font-semibold text-emerald-900 dark:text-emerald-200">
                  Demande enregistrée avec succès
                </p>
                <p className="text-emerald-800 dark:text-emerald-300 text-xs leading-relaxed">
                  Référence <span className="font-mono tabular-nums">{submittedId}</span> · Statut initial : PENDING.
                  Après validation par un administrateur, vous recevrez votre code d’activation personnel à l’adresse{' '}
                  <span className="font-medium">{email.trim().toLowerCase()}</span>.
                </p>
              </div>
            </div>

            <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1.5 border-t border-slate-200 dark:border-slate-800 pt-4">
              <p className="font-medium text-slate-800 dark:text-slate-200">Prochaine étape :</p>
              <p>
                Une fois le code reçu par e-mail, rendez-vous sur l’écran de connexion dans l’onglet « Activer un code
                démo » avec cette même adresse e-mail.
              </p>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={resetAndClose}
                className="px-4 py-2 rounded-md text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition-colors cursor-pointer"
              >
                Compris
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {error && (
              <div className="p-3 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs flex items-start gap-2">
                <AlertCircle size={16} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Nom complet <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ex. Camille Martin"
                className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Adresse e-mail <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="camille.martin@universite.fr"
                className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Établissement / Niveau / Filière <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <input
                type="text"
                required
                value={schoolOrLevel}
                onChange={(e) => setSchoolOrLevel(e.target.value)}
                placeholder="Ex. L3 Informatique — Université Paris-Saclay"
                className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Objectif ou besoin (optionnel)
              </label>
              <textarea
                rows={3}
                maxLength={500}
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                placeholder="Ex. Préparation aux examens de fin de semestre et suivi de fiches de révision..."
                className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-600 resize-none"
              />
            </div>

            <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={resetAndClose}
                className="px-4 py-2 rounded-md text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-md text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                {submitting ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                Envoyer la demande
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
