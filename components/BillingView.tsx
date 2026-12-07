import React, { useEffect, useState } from 'react';
import {
  CreditCard,
  Landmark,
  Banknote,
  CheckCircle2,
  AlertCircle,
  Copy,
  Printer,
  FileCheck2,
  ExternalLink,
  KeyRound,
  Mail,
  Palette,
  CalendarClock,
  GraduationCap,
  History,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { PaymentMethod, PaymentRecord, Profile, SubscriptionCycle, WorkspaceView } from '../types';
import { dbService } from '../services/database';
import {
  FREE_ESSENTIALS_LIST,
  PREMIUM_FEATURES_CATALOG,
  getPlanLabel,
  isPremiumActive,
} from '../services/planFeatures';
import { LegalModal } from './Auth/LegalModal';

interface PaymentConfigResponse {
  currency: string;
  monthlyMad: number;
  annualMad: number;
  bankName: string;
  bankBeneficiary: string;
  bankRib: string;
  bankConfigured: boolean;
  cmiCheckoutUrl: string;
  cmiConfigured: boolean;
}

interface BillingViewProps {
  profile: Profile;
  payments: PaymentRecord[];
  onActivateDemoCode: (code: string) => Promise<void>;
  onOpenDemoRequest: () => void;
  onNavigate?: (view: WorkspaceView) => void;
}

const METHOD_LABELS: Record<PaymentMethod, string> = {
  CARD_CMI: 'Carte bancaire Maroc (CMI / Visa / Mastercard)',
  BANK_TRANSFER_RIB: 'Virement bancaire Maroc (RIB)',
  CASH_SLIP: 'Espèces / Versement guichet (Bon MAD)',
};

const STATUS_LABELS: Record<PaymentRecord['status'], string> = {
  PENDING_VERIFICATION: 'En vérification',
  PAID: 'Payé & Activé',
  REJECTED: 'Refusé',
};

export const BillingView: React.FC<BillingViewProps> = ({
  profile,
  payments,
  onActivateDemoCode,
  onOpenDemoRequest,
  onNavigate,
}) => {
  const activePremium = isPremiumActive(profile);
  const isFullPremiumOrAdmin = profile.plan === 'PREMIUM' || profile.role === 'ADMIN';
  const isDemoActive = !isFullPremiumOrAdmin && profile.plan === 'PREMIUM_DEMO' && activePremium;
  const [showUpgradeDuringDemo, setShowUpgradeDuringDemo] = useState(false);
  const [config, setConfig] = useState<PaymentConfigResponse | null>(null);
  const [cycle, setCycle] = useState<SubscriptionCycle>('ANNUAL');
  const [method, setMethod] = useState<PaymentMethod>('BANK_TRANSFER_RIB');
  const [proofRef, setProofRef] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [orderFeedback, setOrderFeedback] = useState<{
    orderReference: string;
    amountMad: number;
    adminNotifiedViaServer: boolean;
    mailtoHref: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [demoCode, setDemoCode] = useState('');
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoFeedback, setDemoFeedback] = useState<string | null>(null);

  const [receiptModal, setReceiptModal] = useState<PaymentRecord | null>(null);
  const [cashSlipPreview, setCashSlipPreview] = useState<PaymentRecord | null>(null);
  const [legalPaymentOpen, setLegalPaymentOpen] = useState(false);

  useEffect(() => {
    fetch('/api/payments/config')
      .then((r) => r.json())
      .then((data) => setConfig(data))
      .catch(() => {
        setConfig({
          currency: 'MAD',
          monthlyMad: 49,
          annualMad: 390,
          bankName: 'Banque Marocaine (RIB à configurer)',
          bankBeneficiary: 'EVO STUDY Éducation Maroc',
          bankRib: '',
          bankConfigured: false,
          cmiCheckoutUrl: '',
          cmiConfigured: false,
        });
      });
  }, []);

  const amountMad = cycle === 'ANNUAL' ? config?.annualMad || 390 : config?.monthlyMad || 49;

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setOrderFeedback(null);
    setIsSubmitting(true);
    try {
      const res = await dbService.createPaymentOrder(profile, {
        billingCycle: cycle,
        paymentMethod: method,
        proofReference: proofRef,
      });
      setOrderFeedback(res);
      setProofRef('');
    } catch (err: any) {
      setError(err?.message || 'Impossible d’enregistrer votre commande.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopy = (val: string) => {
    navigator.clipboard.writeText(val).catch(() => {});
  };

  const handleActivateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setDemoFeedback(null);
    setError(null);
    setDemoLoading(true);
    try {
      await onActivateDemoCode(demoCode);
      setDemoFeedback('Code activé : votre accès Démo Premium est maintenant ouvert.');
      setDemoCode('');
    } catch (err: any) {
      setError(err?.message || 'Code invalide ou expiré.');
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Current Plan Status */}
      <section className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[var(--text-muted)]">Statut de votre espace</p>
          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              {getPlanLabel(profile)}
            </h2>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 size={12} /> 100 % gratuit · 20 / 20 modules avancés débloqués
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Toutes les fonctionnalités d’EVO STUDY sont gratuites et accessibles sans aucune restriction. Le soutien financier en Dirhams (MAD) ci-dessous est entièrement facultatif.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setLegalPaymentOpen(true)}
          className="px-3.5 py-2 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
        >
          Informations légales (Maroc / MAD)
        </button>
      </section>

      {/* Quick Launch Panel — Everything Unlocked Free */}
      <section className="p-5 rounded-lg border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
              Accès complet activé gratuitement pour tous
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Aucun abonnement obligatoire n’est requis. Accédez librement à tous les outils avancés :
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowUpgradeDuringDemo((v) => !v)}
            className="px-3 py-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            {showUpgradeDuringDemo ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            Soutenir le projet (MAD · optionnel)
          </button>
        </div>

          {onNavigate && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('planning')}
                className="p-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-left hover:border-[var(--accent-primary)] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                  <CalendarClock size={14} className="text-[var(--accent-primary)]" />
                  Planning Algo & IA
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] mt-1">Solveur, Gemini & rattrapage</p>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('customization')}
                className="p-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-left hover:border-[var(--accent-primary)] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                  <Palette size={14} className="text-[var(--accent-primary)]" />
                  Studio de personnalisation
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] mt-1">Palettes, widgets & règles</p>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('grades')}
                className="p-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-left hover:border-[var(--accent-primary)] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                  <GraduationCap size={14} className="text-[var(--accent-primary)]" />
                  Simulateur & Prévisions
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] mt-1">3 scénarios & note requise</p>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('history')}
                className="p-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-left hover:border-[var(--accent-primary)] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                  <History size={14} className="text-[var(--accent-primary)]" />
                  Backups & Bilan PDF
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] mt-1">Illimité & relevé imprimable</p>
              </button>
            </div>
          )}
        </section>

      {/* Optional Voluntary Support Checkout (Never Required) */}
      {showUpgradeDuringDemo && (
      <>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">Accès Étudiant Complet</h3>
            <span className="font-mono tabular-nums text-sm font-bold text-emerald-700 dark:text-emerald-400">0 MAD</span>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Inclus par défaut pour tous les comptes vérifiés : outils quotidiens et modules avancés.
          </p>
          <ul className="space-y-1.5 text-xs text-[var(--text-secondary)] pt-2 border-t border-[var(--border-subtle)]">
            {FREE_ESSENTIALS_LIST.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <CheckCircle2 size={13} className="text-emerald-600 shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <button
          type="button"
          onClick={() => setCycle('MONTHLY')}
          className={`p-5 rounded-lg border text-left transition-colors cursor-pointer space-y-3 ${
            cycle === 'MONTHLY'
              ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)]'
          }`}
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">Soutien Mensuel (Optionnel)</h3>
            <span className="font-mono tabular-nums text-base font-bold text-[var(--accent-primary)]">
              {config?.monthlyMad || 49} MAD <span className="text-xs font-normal">/ mois</span>
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Contribution volontaire pour soutenir l’hébergement et la maintenance d’EVO STUDY.
          </p>
          <p className="text-[11px] font-mono text-[var(--accent-ink)]">
            {cycle === 'MONTHLY' ? '✓ Palier sélectionné' : 'Cliquer pour choisir ce palier'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setCycle('ANNUAL')}
          className={`p-5 rounded-lg border text-left transition-colors cursor-pointer space-y-3 ${
            cycle === 'ANNUAL'
              ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)]'
          }`}
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">Soutien Annuel (Optionnel)</h3>
            <span className="font-mono tabular-nums text-base font-bold text-[var(--accent-primary)]">
              {config?.annualMad || 390} MAD <span className="text-xs font-normal">/ an</span>
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Contribution annuelle volontaire pour soutenir l’évolution et l’accès gratuit d’EVO STUDY.
          </p>
          <p className="text-[11px] font-mono text-[var(--accent-ink)]">
            {cycle === 'ANNUAL' ? '✓ Palier sélectionné' : 'Cliquer pour choisir ce palier'}
          </p>
        </button>
      </div>

      {/* Morocco Payment Checkout */}
      <section className="p-6 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-5">
        <div className="border-b border-[var(--border-subtle)] pb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
              Régler au Maroc en Dirhams (MAD)
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Montant sélectionné : <span className="font-mono font-bold text-[var(--text-primary)]">{amountMad} MAD</span> ({cycle === 'ANNUAL' ? 'Annuel' : 'Mensuel'})
            </p>
          </div>
          <span className="text-[11px] font-mono px-2.5 py-1 rounded bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
            Validation légale &amp; reçu officiel
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => setMethod('CARD_CMI')}
            className={`p-3.5 rounded-md border text-left space-y-1 cursor-pointer ${
              method === 'CARD_CMI'
                ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
              <CreditCard size={15} className="text-[var(--accent-primary)]" /> Carte bancaire (CMI)
            </div>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Cartes marocaines CMI, Visa, Mastercard.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setMethod('BANK_TRANSFER_RIB')}
            className={`p-3.5 rounded-md border text-left space-y-1 cursor-pointer ${
              method === 'BANK_TRANSFER_RIB'
                ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
              <Landmark size={15} className="text-[var(--accent-primary)]" /> Virement bancaire (RIB)
            </div>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Virement depuis votre application bancaire marocaine.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setMethod('CASH_SLIP')}
            className={`p-3.5 rounded-md border text-left space-y-1 cursor-pointer ${
              method === 'CASH_SLIP'
                ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
              <Banknote size={15} className="text-[var(--accent-primary)]" /> Espèces / Guichet (Bon MAD)
            </div>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Bon de versement imprimable à régler en agence.
            </p>
          </button>
        </div>

        {/* Method Details */}
        <div className="p-4 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs space-y-2 text-[var(--text-secondary)]">
          {method === 'BANK_TRANSFER_RIB' && (
            <>
              <p className="font-semibold text-[var(--text-primary)]">
                Coordonnées de virement bancaire (Maroc)
              </p>
              <p>Banque : <strong className="text-[var(--text-primary)]">{config?.bankName}</strong> · Bénéficiaire : <strong className="text-[var(--text-primary)]">{config?.bankBeneficiary}</strong></p>
              {config?.bankConfigured ? (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="font-mono px-2.5 py-1 rounded bg-[var(--bg-surface)] border border-[var(--border-strong)] font-semibold text-[var(--text-primary)]">
                    RIB : {config.bankRib}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(config.bankRib)}
                    className="px-2.5 py-1 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy size={12} /> Copier RIB
                  </button>
                </div>
              ) : (
                <p className="text-amber-700 dark:text-amber-400">
                  Le RIB professionnel (`MA_BANK_RIB`) n’est pas encore renseigné dans l’environnement serveur. Enregistrez votre commande ci-dessous et contactez l’administration pour recevoir le RIB officiel.
                </p>
              )}
            </>
          )}

          {method === 'CARD_CMI' && (
            <>
              <p className="font-semibold text-[var(--text-primary)]">
                Règlement par carte marocaine (CMI / Visa / Mastercard)
              </p>
              {config?.cmiConfigured ? (
                <div className="space-y-2">
                  <p>1. Effectuez le règlement de {amountMad} MAD sur la passerelle CMI sécurisée, puis saisissez votre référence de transaction ci-dessous.</p>
                  <a
                    href={config.cmiCheckoutUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white font-semibold"
                  >
                    Ouvrir le terminal CMI <ExternalLink size={12} />
                  </a>
                </div>
              ) : (
                <p className="text-[var(--text-secondary)]">
                  La passerelle CMI marchande (`CMI_CHECKOUT_URL`) est en mode validation manuelle : enregistrez votre commande pour obtenir la référence `EVO-MA-...` et finaliser la vérification avec l’administrateur.
                </p>
              )}
            </>
          )}

          {method === 'CASH_SLIP' && (
            <>
              <p className="font-semibold text-[var(--text-primary)]">
                Versement espèces / guichet bancaire ou agence partenaire
              </p>
              <p className="text-[var(--text-secondary)]">
                Créez d’abord la commande ci-dessous pour générer votre bon numéroté (`EVO-MA-...`) imprimable en Dirhams ({amountMad} MAD), puis indiquez la référence du reçu d’agence.
              </p>
            </>
          )}
        </div>

        <form onSubmit={handleSubmitOrder} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Référence du justificatif / reçu de virement ou transaction (si déjà effectué)
            </label>
            <input
              type="text"
              value={proofRef}
              onChange={(e) => setProofRef(e.target.value)}
              placeholder="Ex: VIR-CIH-849201 ou Nom de l'émetteur + date (laisser vide si paiement après bon)"
              className="w-full px-3 py-2 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] text-xs"
            />
          </div>

          {error && (
            <div className="p-3 rounded-md border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
              <AlertCircle size={14} /> {error}
            </div>
          )}

          {orderFeedback && (
            <div className="p-4 rounded-md border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-xs space-y-2">
              <p className="font-semibold text-emerald-800 dark:text-emerald-200">
                Commande enregistrée : <span className="font-mono">{orderFeedback.orderReference}</span> ({orderFeedback.amountMad} MAD)
              </p>
              <p className="text-[var(--text-secondary)]">
                {orderFeedback.adminNotifiedViaServer
                  ? "L'administrateur a été notifié automatiquement pour vérification et activation de votre compte."
                  : "Utilisez le bouton ci-dessous pour transmettre directement votre référence à l'administrateur."}
              </p>
              <a
                href={orderFeedback.mailtoHref}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium"
              >
                <Mail size={13} /> Envoyer la confirmation par e-mail
              </a>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="px-4 py-2.5 rounded-md text-xs font-semibold bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-white inline-flex items-center gap-2 cursor-pointer"
          >
            <FileCheck2 size={14} />
            {isSubmitting
              ? 'Enregistrement de la commande…'
              : `Enregistrer la commande (${amountMad} MAD)`}
          </button>
        </form>
      </section>
      </>
      )}

      {/* Demo Code Activation */}
      {!activePremium && (
        <section className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">Vous avez déjà un code démo Premium ?</h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Activez un code approuvé envoyé par l’administration (14 jours) ou faites une demande gratuite.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenDemoRequest}
              className="px-3 py-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              Demander une démo gratuite
            </button>
          </div>
          <form onSubmit={handleActivateCode} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={demoCode}
              onChange={(e) => setDemoCode(e.target.value.toUpperCase())}
              placeholder="EVO-DEMO-XXXX-XXXX"
              className="px-3 py-2 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] font-mono text-xs uppercase"
            />
            <button
              type="submit"
              disabled={demoLoading || !demoCode.trim()}
              className="px-4 py-2 rounded-md border border-[var(--border-strong)] bg-[var(--bg-hover)] hover:opacity-90 text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <KeyRound size={13} /> {demoLoading ? 'Validation…' : 'Activer le code'}
            </button>
          </form>
          {demoFeedback && <p className="text-xs text-emerald-700 dark:text-emerald-400">{demoFeedback}</p>}
        </section>
      )}

      {/* User Payment Orders & Official Receipts */}
      {(!isFullPremiumOrAdmin || payments.length > 0) && (
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border-subtle)]">
          <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">Historique des paiements &amp; reçus officiels</h3>
        </div>
        {payments.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--text-muted)]">
            Aucune commande enregistrée sur ce compte.
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {payments.map((p) => (
              <div key={p.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">{p.orderReference}</span>
                    <span className="font-mono tabular-nums text-xs font-bold text-[var(--text-primary)]">{p.amountMad} MAD</span>
                    <span
                      className={`text-[11px] font-medium px-2 py-0.5 rounded border ${
                        p.status === 'PAID'
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                          : p.status === 'REJECTED'
                          ? 'border-red-300 bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300'
                          : 'border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                      }`}
                    >
                      {STATUS_LABELS[p.status]}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {METHOD_LABELS[p.paymentMethod]} · {new Date(p.createdAt).toLocaleDateString('fr-FR')}
                    {p.proofReference ? ` · Réf: ${p.proofReference}` : ''}
                  </p>
                  {p.rejectionReason && (
                    <p className="text-xs text-red-600 dark:text-red-400">Motif : {p.rejectionReason}</p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {p.paymentMethod === 'CASH_SLIP' && p.status === 'PENDING_VERIFICATION' && (
                    <button
                      type="button"
                      onClick={() => setCashSlipPreview(p)}
                      className="px-3 py-1.5 rounded border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Printer size={13} /> Bon de versement
                    </button>
                  )}
                  {p.status === 'PAID' && (
                    <button
                      type="button"
                      onClick={() => setReceiptModal(p)}
                      className="px-3 py-1.5 rounded bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Printer size={13} /> Reçu officiel
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      )}

      {/* Complete 20 Features Index */}
      <section className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
            Les 20 fonctionnalités avancées incluses gratuitement pour tous
          </h3>
          <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
            Toutes actives sur votre compte
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {PREMIUM_FEATURES_CATALOG.map((feat) => (
            <div key={feat.id} className="p-3 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] font-mono uppercase text-[var(--accent-primary)]">
                  #{feat.id} · {feat.category}
                </p>
                <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                  Inclus
                </span>
              </div>
              <p className="text-xs font-semibold text-[var(--text-primary)]">{feat.title}</p>
              <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">{feat.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Printable Official Receipt Modal */}
      {receiptModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-lg max-w-lg w-full p-6 space-y-4 print-surface">
            <div className="flex items-start justify-between border-b border-[var(--border-subtle)] pb-3">
              <div>
                <p className="font-display text-base font-bold">EVO STUDY — Reçu officiel de paiement</p>
                <p className="text-xs font-mono text-[var(--text-muted)]">N° {receiptModal.receiptNumber}</p>
              </div>
              <button
                type="button"
                onClick={() => setReceiptModal(null)}
                className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] print-hidden cursor-pointer"
              >
                Fermer
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <p><strong>Étudiant :</strong> {receiptModal.fullName} ({receiptModal.userEmail})</p>
              <p><strong>Référence commande :</strong> <span className="font-mono">{receiptModal.orderReference}</span></p>
              <p><strong>Formule :</strong> Premium {receiptModal.billingCycle === 'ANNUAL' ? 'Annuel' : 'Mensuel'}</p>
              <p><strong>Méthode :</strong> {METHOD_LABELS[receiptModal.paymentMethod]}</p>
              <p><strong>Montant réglé :</strong> <span className="font-mono font-bold">{receiptModal.amountMad} MAD</span></p>
              <p><strong>Date de validation :</strong> {receiptModal.validatedAt ? new Date(receiptModal.validatedAt).toLocaleString('fr-FR') : '—'}</p>
            </div>
            <div className="pt-3 border-t border-[var(--border-subtle)] flex justify-end gap-2 print-hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-md bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer size={13} /> Imprimer / Enregistrer PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable Cash Slip Modal */}
      {cashSlipPreview && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-lg max-w-lg w-full p-6 space-y-4 print-surface">
            <div className="flex items-start justify-between border-b border-[var(--border-subtle)] pb-3">
              <div>
                <p className="font-display text-base font-bold">EVO STUDY — Bon de versement (Maroc)</p>
                <p className="text-xs font-mono text-[var(--text-muted)]">Réf. {cashSlipPreview.orderReference}</p>
              </div>
              <button
                type="button"
                onClick={() => setCashSlipPreview(null)}
                className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] print-hidden cursor-pointer"
              >
                Fermer
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <p><strong>Bénéficiaire :</strong> {config?.bankBeneficiary}</p>
              <p><strong>Banque :</strong> {config?.bankName}</p>
              {config?.bankRib && <p><strong>RIB :</strong> <span className="font-mono">{config.bankRib}</span></p>}
              <p><strong>Déposant :</strong> {cashSlipPreview.fullName} ({cashSlipPreview.userEmail})</p>
              <p><strong>Montant exact à verser :</strong> <span className="font-mono font-bold text-sm">{cashSlipPreview.amountMad} MAD</span></p>
              <p><strong>Motif obligatoire :</strong> <span className="font-mono">{cashSlipPreview.orderReference}</span></p>
            </div>
            <div className="pt-3 border-t border-[var(--border-subtle)] flex justify-end gap-2 print-hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-md bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer size={13} /> Imprimer le bon MAD
              </button>
            </div>
          </div>
        </div>
      )}

      {legalPaymentOpen && (
        <LegalModal initialTab="payment" onClose={() => setLegalPaymentOpen(false)} />
      )}
    </div>
  );
};
