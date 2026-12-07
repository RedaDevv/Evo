import React, { useState } from 'react';
import { X, CheckCircle2, AlertCircle, Loader2, Send, Mail } from 'lucide-react';
import { useSubmit } from '@formspree/react';
import { BOOTSTRAP_ADMIN_EMAIL, dbService } from '../../services/database';

const FORMSPREE_FORM_ID = import.meta.env.VITE_FORMSPREE_FORM_ID || 'moewqrar';

interface DemoRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultEmail?: string;
  defaultName?: string;
}

interface SubmissionResult {
  id: string;
  adminNotifiedViaServer: boolean;
  adminNotifiedViaFormspree: boolean;
  adminReviewUrl: string;
  adminMailtoHref: string;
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
  const [result, setResult] = useState<SubmissionResult | null>(null);

  const submitToFormspree = useSubmit(FORMSPREE_FORM_ID);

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
      const res = await dbService.submitDemoRequest({
        fullName: cleanName,
        email: cleanEmail,
        schoolOrLevel: cleanSchool,
        objective,
      });

      let adminNotifiedViaFormspree = false;
      try {
        const fsResult = await submitToFormspree({
          requestId: res.id,
          fullName: cleanName,
          email: cleanEmail,
          schoolOrLevel: cleanSchool,
          objective: objective.trim() || 'Non précisé',
          adminReviewUrl: res.adminReviewUrl,
          _subject: `EVO STUDY — Demande démo Premium (${cleanName})`,
        });
        adminNotifiedViaFormspree = fsResult.kind === 'success';
      } catch {
        adminNotifiedViaFormspree = false;
      }

      setResult({
        ...res,
        adminNotifiedViaFormspree,
      });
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
    setResult(null);
    setError('');
    onClose();
  };

  const adminNotified = Boolean(result?.adminNotifiedViaServer || result?.adminNotifiedViaFormspree);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="demo-request-title"
    >
      <div className="w-full max-w-lg bg-[var(--surface)] border border-[var(--border)] rounded-lg overflow-hidden text-[var(--text)]">
        <div className="px-6 py-4 border-b border-[var(--border)] flex items-center justify-between">
          <div>
            <h2 id="demo-request-title" className="font-display text-base font-semibold text-[var(--text)]">
              Demander une démo Premium gratuite
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Validation administrateur · Code unique valable 7 jours pour 14 jours d’essai
            </p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Fermer"
            className="p-2 rounded-md text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {result ? (
          <div className="p-6 space-y-5">
            <div className="p-4 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 flex items-start gap-3">
              <CheckCircle2 size={18} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-1.5 text-sm">
                <p className="font-semibold text-emerald-900 dark:text-emerald-200">
                  Demande enregistrée avec succès
                </p>
                <p className="text-emerald-800 dark:text-emerald-300 text-xs leading-relaxed">
                  Référence <span className="font-mono tabular-nums">{result.id}</span> · Statut : PENDING.
                  {adminNotified ? (
                    <>
                      {' '}
                      Une notification automatique vient d’être transmise à l’administrateur ({BOOTSTRAP_ADMIN_EMAIL}).
                    </>
                  ) : (
                    <>
                      {' '}
                      Votre demande est visible dans la console d’administration ({BOOTSTRAP_ADMIN_EMAIL}).
                    </>
                  )}
                </p>
              </div>
            </div>

            {!adminNotified && (
              <div className="p-3.5 rounded-md bg-[var(--surface-muted)] border border-[var(--border)] space-y-2.5">
                <p className="text-xs text-[var(--text)] leading-relaxed">
                  Pour accélérer la validation, vous pouvez également prévenir l’administrateur directement par e-mail avec vos informations pré-remplies :
                </p>
                <a
                  href={result.adminMailtoHref}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-muted)] transition-colors"
                >
                  <Mail size={14} /> Envoyer la notification à {BOOTSTRAP_ADMIN_EMAIL}
                </a>
              </div>
            )}

            <div className="text-xs text-[var(--text-muted)] space-y-1.5 border-t border-[var(--border)] pt-4">
              <p className="font-medium text-[var(--text)]">Prochaine étape :</p>
              <p>
                Une fois le code reçu à l’adresse <span className="font-medium text-[var(--text)]">{email.trim().toLowerCase()}</span>,
                rendez-vous sur l’écran de connexion dans l’onglet « Code démo » pour l’activer.
              </p>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={resetAndClose}
                className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white transition-colors cursor-pointer"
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
              <label className="block text-xs font-medium text-[var(--text)] mb-1.5">
                Nom complet <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ex. Camille Martin"
                className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text)] mb-1.5">
                Adresse e-mail <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="camille.martin@universite.fr"
                className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text)] mb-1.5">
                Établissement / Niveau / Filière <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <input
                type="text"
                required
                value={schoolOrLevel}
                onChange={(e) => setSchoolOrLevel(e.target.value)}
                placeholder="Ex. L3 Informatique — Université Paris-Saclay"
                className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text)] mb-1.5">
                Objectif ou besoin (optionnel)
              </label>
              <textarea
                rows={3}
                maxLength={500}
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                placeholder="Ex. Suivi de mes notes, préparation aux examens et fiches de révision..."
                className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] resize-none"
              />
            </div>

            <div className="pt-2 flex items-center justify-end gap-3 border-t border-[var(--border)]">
              <button
                type="button"
                onClick={resetAndClose}
                className="px-4 py-2 rounded-md text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-white flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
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
