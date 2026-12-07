import React from 'react';
import { useForm, ValidationError } from '@formspree/react';
import { X, CheckCircle2, Loader2, Send } from 'lucide-react';

const FORMSPREE_FORM_ID = import.meta.env.VITE_FORMSPREE_FORM_ID || 'moewqrar';

interface ContactModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultEmail?: string;
  defaultName?: string;
}

export const ContactModal: React.FC<ContactModalProps> = ({
  isOpen,
  onClose,
  defaultEmail = '',
  defaultName = '',
}) => {
  const [state, handleSubmit, reset] = useForm(FORMSPREE_FORM_ID);

  if (!isOpen) return null;

  const handleClose = () => {
    reset();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="contact-modal-title"
    >
      <div className="w-full max-w-lg bg-[var(--surface)] border border-[var(--border)] rounded-lg overflow-hidden text-[var(--text)]">
        <div className="px-6 py-4 border-b border-[var(--border)] flex items-center justify-between">
          <div>
            <h2 id="contact-modal-title" className="font-display text-base font-semibold text-[var(--text)]">
              Contacter l’équipe EVO STUDY
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Question sur l’espace étudiant, accès établissement ou support technique
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Fermer"
            className="p-2 rounded-md text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {state.succeeded ? (
          <div className="p-6 space-y-5">
            <div className="p-4 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 flex items-start gap-3">
              <CheckCircle2 size={18} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-1 text-sm">
                <p className="font-semibold text-emerald-900 dark:text-emerald-200">
                  Message envoyé avec succès
                </p>
                <p className="text-emerald-800 dark:text-emerald-300 text-xs leading-relaxed">
                  Merci pour votre message. L’administrateur vous répondra par e-mail dans les plus brefs délais.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={reset}
                className="px-4 py-2 rounded-md text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer"
              >
                Envoyer un autre message
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white transition-colors cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            <ValidationError
              errors={state.errors}
              className="p-3 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs"
            />

            <div>
              <label htmlFor="contact-fullName" className="block text-xs font-medium text-[var(--text)] mb-1.5">
                Nom complet <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <input
                id="contact-fullName"
                type="text"
                name="fullName"
                required
                defaultValue={defaultName}
                placeholder="Ex. Camille Martin"
                className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
              <ValidationError
                prefix="Nom"
                field="fullName"
                errors={state.errors}
                className="mt-1 text-xs text-red-600 dark:text-red-400"
              />
            </div>

            <div>
              <label htmlFor="contact-email" className="block text-xs font-medium text-[var(--text)] mb-1.5">
                Adresse e-mail <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <input
                id="contact-email"
                type="email"
                name="email"
                required
                defaultValue={defaultEmail}
                placeholder="camille.martin@universite.fr"
                className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
              <ValidationError
                prefix="E-mail"
                field="email"
                errors={state.errors}
                className="mt-1 text-xs text-red-600 dark:text-red-400"
              />
            </div>

            <div>
              <label htmlFor="contact-subject" className="block text-xs font-medium text-[var(--text)] mb-1.5">
                Sujet
              </label>
              <select
                id="contact-subject"
                name="subject"
                defaultValue="Question générale"
                className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              >
                <option value="Question générale">Question générale</option>
                <option value="Accès & Démo Premium">Accès &amp; Démo Premium</option>
                <option value="Support technique">Support technique</option>
                <option value="Partenariat établissement">Partenariat établissement</option>
              </select>
            </div>

            <div>
              <label htmlFor="contact-message" className="block text-xs font-medium text-[var(--text)] mb-1.5">
                Message <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <textarea
                id="contact-message"
                name="message"
                rows={4}
                required
                placeholder="Décrivez votre question ou votre besoin..."
                className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] resize-none"
              />
              <ValidationError
                prefix="Message"
                field="message"
                errors={state.errors}
                className="mt-1 text-xs text-red-600 dark:text-red-400"
              />
            </div>

            <div className="pt-2 flex items-center justify-end gap-3 border-t border-[var(--border)]">
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 rounded-md text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={state.submitting}
                className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-white flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                {state.submitting ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                Envoyer
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
