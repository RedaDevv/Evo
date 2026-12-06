import React from 'react';
import { X, Shield, Scale } from 'lucide-react';

interface LegalModalProps {
  isOpen: boolean;
  onClose: () => void;
  type: 'privacy' | 'terms';
}

export const LegalModal: React.FC<LegalModalProps> = ({ isOpen, onClose, type }) => {
  if (!isOpen) return null;

  const isPrivacy = type === 'privacy';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
    >
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden flex flex-col max-h-[85vh]">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
              {isPrivacy ? <Shield size={18} /> : <Scale size={18} />}
            </div>
            <div>
              <h2 id="legal-modal-title" className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                {isPrivacy ? 'Politique de confidentialité' : 'Conditions d’utilisation'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                EVO STUDY · Dernière mise à jour décembre 2026
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-2 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
          {isPrivacy ? (
            <>
              <section className="space-y-1.5">
                <h3 className="font-display font-semibold text-slate-900 dark:text-slate-100">
                  01. Données collectées et finalité
                </h3>
                <p>
                  EVO STUDY collecte uniquement les informations nécessaires au fonctionnement de votre espace de
                  travail académique : nom complet, adresse e-mail, matières, tâches, paquets de flashcards,
                  sessions chronométrées, instantanés de sauvegarde et journaux d’activité.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-display font-semibold text-slate-900 dark:text-slate-100">
                  02. Demandes de démo Premium
                </h3>
                <p>
                  Lorsqu’une demande de démo Premium gratuite est soumise, les coordonnées saisies (nom, e-mail,
                  établissement ou niveau, objectif) sont enregistrées dans Cloud Firestore afin qu’un administrateur
                  puisse examiner la demande et délivrer un code d’activation temporaire par e-mail.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-display font-semibold text-slate-900 dark:text-slate-100">
                  03. Isolation, portabilité et suppression
                </h3>
                <p>
                  Vos données privées sont isolées par identifiant utilisateur authentifié et protégées par les
                  règles de sécurité Firestore. Vous pouvez exporter l’intégralité de vos données aux formats JSON
                  et CSV à tout moment depuis l’onglet Historique & Sauvegardes.
                </p>
              </section>
            </>
          ) : (
            <>
              <section className="space-y-1.5">
                <h3 className="font-display font-semibold text-slate-900 dark:text-slate-100">
                  01. Objet de la plateforme
                </h3>
                <p>
                  EVO STUDY met à disposition des outils de planification scolaire, de suivi de tâches, de
                  mémorisation par répétition espacée et d’analyse du temps d’étude. L’accès complet requiert un
                  compte authentifié et vérifié.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-display font-semibold text-slate-900 dark:text-slate-100">
                  02. Codes d’accès Démo Premium
                </h3>
                <p>
                  Un code d’activation démo Premium approuvé est personnel, lié à l’adresse e-mail de la demande,
                  utilisable une seule fois dans un délai de 7 jours suivant son émission, et confère le statut
                  PREMIUM_DEMO pour une durée de 14 jours avant retour automatique au plan gratuit.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-display font-semibold text-slate-900 dark:text-slate-100">
                  03. Rôles et modération
                </h3>
                <p>
                  Les comptes standards disposent du rôle STUDENT. Les modérateurs (MODERATOR) supervisent la
                  publication des modèles de projets partagés, et les administrateurs (ADMIN) gèrent les validations
                  de demandes de démo et l’attribution des rôles.
                </p>
              </section>
            </>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-md text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};
