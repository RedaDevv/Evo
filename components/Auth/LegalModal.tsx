import React, { useEffect, useState } from 'react';
import { X, Shield, Scale, Banknote, HelpCircle } from 'lucide-react';

type LegalTab = 'help' | 'privacy' | 'terms' | 'payment';

interface LegalModalProps {
  isOpen?: boolean;
  onClose: () => void;
  type?: LegalTab;
  initialTab?: LegalTab;
}

export const LegalModal: React.FC<LegalModalProps> = ({
  isOpen = true,
  onClose,
  type,
  initialTab,
}) => {
  const [activeTab, setActiveTab] = useState<LegalTab>(initialTab || type || 'privacy');

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
    else if (type) setActiveTab(type);
  }, [initialTab, type, isOpen]);

  if (!isOpen) return null;

  const title =
    activeTab === 'help'
      ? 'Aide & Foire aux questions'
      : activeTab === 'privacy'
      ? 'Politique de confidentialité'
      : activeTab === 'payment'
      ? 'Conditions de paiement · Maroc (MAD)'
      : 'Conditions d’utilisation';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
    >
      <div className="w-full max-w-2xl bg-[var(--surface)] border border-[var(--border)] rounded-lg overflow-hidden flex flex-col max-h-[85vh]">
        <div className="px-6 py-4 border-b border-[var(--border)] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-md bg-[var(--surface-muted)] border border-[var(--border)] flex items-center justify-center text-[var(--accent)]">
              {activeTab === 'help' ? (
                <HelpCircle size={18} />
              ) : activeTab === 'privacy' ? (
                <Shield size={18} />
              ) : activeTab === 'payment' ? (
                <Banknote size={18} />
              ) : (
                <Scale size={18} />
              )}
            </div>
            <div>
              <h2 id="legal-modal-title" className="font-display text-base font-semibold text-[var(--text)]">
                {title}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                EVO STUDY · Documentation &amp; Cadre légal
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-2 rounded-md text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="px-6 pt-3 border-b border-[var(--border)] flex flex-wrap gap-2 bg-[var(--surface-muted)]">
          <button
            type="button"
            onClick={() => setActiveTab('help')}
            className={`px-3 py-2 text-xs font-semibold border-b-2 cursor-pointer ${
              activeTab === 'help'
                ? 'border-[var(--accent)] text-[var(--accent)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            Aide &amp; FAQ
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('privacy')}
            className={`px-3 py-2 text-xs font-semibold border-b-2 cursor-pointer ${
              activeTab === 'privacy'
                ? 'border-[var(--accent)] text-[var(--accent)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            Confidentialité
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('terms')}
            className={`px-3 py-2 text-xs font-semibold border-b-2 cursor-pointer ${
              activeTab === 'terms'
                ? 'border-[var(--accent)] text-[var(--accent)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            Conditions d’utilisation
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('payment')}
            className={`px-3 py-2 text-xs font-semibold border-b-2 cursor-pointer ${
              activeTab === 'payment'
                ? 'border-[var(--accent)] text-[var(--accent)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            Paiements (Maroc / MAD)
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 text-sm leading-relaxed text-[var(--text)]">
          {activeTab === 'help' && (
            <>
              <section className="space-y-1.5">
                <h3 className="font-display font-semibold text-[var(--text)]">
                  01. Accès gratuit complet et vérification e-mail
                </h3>
                <p className="text-[var(--text-muted)]">
                  L’inscription se fait avec votre adresse e-mail vérifiée. Dès la connexion, l’ensemble des outils
                  quotidiens et des 20 modules avancés (Planning Algo &amp; IA, Studio de personnalisation, simulateurs,
                  sauvegardes illimitées et bilan PDF) sont accessibles gratuitement.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-display font-semibold text-[var(--text)]">
                  02. Minuteur Focus, Chronomètre libre &amp; Spotify optionnel
                </h3>
                <p className="text-[var(--text-muted)]">
                  Depuis le Tableau de bord, lancez un Pomodoro 25/5, 50/10, une durée personnalisée ou le mode
                  Chrono libre. Vous pouvez activer les sons d’ambiance Web Audio intégrés ou coller un lien Spotify
                  (playlist, album, titre) dans le bloc optionnel sans bloquer votre session si vous travaillez hors
                  Spotify.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-display font-semibold text-[var(--text)]">
                  03. Notes pondérées, Devoirs &amp; Flashcards SM-2
                </h3>
                <p className="text-[var(--text-muted)]">
                  Créez vos matières avec coefficients et objectifs, saisissez vos notes (exportables en CSV), gérez
                  vos devoirs par échéances ou Kanban, et révisez vos flashcards SM-2 au clavier (Espace ou Entrée pour
                  retourner la carte, touches 1 à 4 pour évaluer la mémorisation). Utilisez <span className="font-mono">Ctrl+K</span>{' '}
                  à tout moment pour ouvrir la palette de recherche rapide.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-display font-semibold text-[var(--text)]">
                  04. Sauvegardes et Facturation MAD
                </h3>
                <p className="text-[var(--text-muted)]">
                  Vos instantanés cloud, exports JSON/CSV et paiements en Dirhams (CMI, virement RIB ou versement
                  espèces) sont accessibles depuis les onglets Historique &amp; Backups et Abonnement MAD.
                </p>
              </section>
            </>
          )}

          {activeTab === 'privacy' && (
            <>
              <section className="space-y-1.5">
                <h3 className="font-display font-semibold text-[var(--text)]">
                  01. Données collectées et finalité
                </h3>
                <p className="text-[var(--text-muted)]">
                  EVO STUDY collecte uniquement les informations nécessaires au fonctionnement de votre espace de
                  travail académique : nom complet, adresse e-mail, matières, notes, tâches, paquets de flashcards,
                  sessions chronométrées, préférences de personnalisation, commandes de paiement MAD, instantanés de
                  sauvegarde et journaux d’activité.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-display font-semibold text-[var(--text)]">
                  02. Demandes de démo Premium et justificatifs
                </h3>
                <p className="text-[var(--text-muted)]">
                  Lorsqu’une demande de démo Premium gratuite ou une commande de paiement en Dirhams (MAD) est soumise,
                  les coordonnées et références saisies sont enregistrées dans Cloud Firestore afin qu’un administrateur
                  puisse vérifier la demande, activer le plan correspondant et émettre un reçu officiel numéroté.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-display font-semibold text-[var(--text)]">
                  03. Isolation, portabilité et suppression
                </h3>
                <p className="text-[var(--text-muted)]">
                  Vos données privées sont isolées par identifiant utilisateur authentifié et protégées par les
                  règles de sécurité Firestore. Vous pouvez exporter l’intégralité de vos données aux formats JSON
                  et CSV à tout moment depuis l’onglet Historique &amp; Sauvegardes.
                </p>
              </section>
            </>
          )}

          {activeTab === 'terms' && (
            <>
              <section className="space-y-1.5">
                <h3 className="font-display font-semibold text-[var(--text)]">
                  01. Accès gratuit et intégralité des fonctionnalités
                </h3>
                <p className="text-[var(--text-muted)]">
                  Tous les comptes vérifiés bénéficient gratuitement de l’ensemble des modules d’EVO STUDY : suivi
                  scolaire, calculateurs, simulateurs multi-scénarios, planning algorithmique et IA, Studio de
                  personnalisation, flashcards SM-2, sauvegardes cloud illimitées et export PDF.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-display font-semibold text-[var(--text)]">
                  02. Codes d’activation et clé API personnelle
                </h3>
                <p className="text-[var(--text-muted)]">
                  Les codes d’essai envoyés par l’administration sont personnels et liés à l’adresse e-mail de la
                  demande. Si vous saisissez une clé API Gemini personnelle dans Paramètres, celle-ci reste stockée
                  localement dans votre navigateur et sert uniquement à vos requêtes IA.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-display font-semibold text-[var(--text)]">
                  03. Rôles et modération
                </h3>
                <p className="text-[var(--text-muted)]">
                  Les comptes standards disposent du rôle STUDENT. Les modérateurs (MODERATOR) supervisent la
                  publication des modèles de projets partagés, et les administrateurs (ADMIN) gèrent les validations
                  de demandes de démo, les paiements MAD et l’attribution des rôles.
                </p>
              </section>
            </>
          )}

          {activeTab === 'payment' && (
            <>
              <section className="space-y-1.5">
                <h3 className="font-display font-semibold text-[var(--text)]">
                  01. Accès gratuit et contribution volontaire au Maroc (MAD / DH)
                </h3>
                <p className="text-[var(--text-muted)]">
                  Toutes les fonctionnalités d’EVO STUDY sont gratuites. Si vous choisissez de soutenir librement le
                  projet, des paliers indicatifs en Dirhams marocains (MAD) sont proposés :{' '}
                  <strong className="text-[var(--text)]">49 MAD</strong> (mensuel) ou{' '}
                  <strong className="text-[var(--text)]">390 MAD</strong> (annuel), sans aucune obligation ni blocage
                  d’outils.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-display font-semibold text-[var(--text)]">
                  02. Moyens de paiement acceptés et validation
                </h3>
                <p className="text-[var(--text-muted)]">
                  Trois canaux légaux sont pris en charge au Maroc : règlement par carte bancaire CMI / Visa /
                  Mastercard, virement bancaire sur le RIB officiel de l’éditeur, ou versement espèces au guichet
                  avec bon numéroté (<span className="font-mono">EVO-MA-...</span>). Aucune activation n’est simulée :
                  chaque commande passe au statut <span className="font-mono">PENDING_VERIFICATION</span> jusqu’à
                  validation par l’administrateur après contrôle du justificatif bancaire ou CMI.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-display font-semibold text-[var(--text)]">
                  03. Reçu officiel, rétractation et annulation
                </h3>
                <p className="text-[var(--text-muted)]">
                  Dès validation, un reçu officiel numéroté (<span className="font-mono">REC-EVO-MA-...</span>)
                  imprimable en PDF est mis à disposition dans votre espace Facturation. Vous pouvez interrompre
                  votre renouvellement à l’échéance sans frais ni pénalité ; en cas d’erreur de virement avant
                  activation, contactez l’administration avec votre référence de commande pour régularisation ou
                  remboursement intégral sous 7 jours ouvrés.
                </p>
              </section>
            </>
          )}
        </div>

        <div className="px-6 py-4 border-t border-[var(--border)] bg-[var(--surface-muted)] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};
