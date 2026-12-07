import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Copy,
  Mail,
  KeyRound,
  Search,
  RefreshCw,
  Sun,
  Moon,
  AlertCircle,
  ShieldCheck,
  Palette,
  CreditCard,
  Eye,
  EyeOff,
  Sparkles,
  Trash2,
  Loader2,
  HelpCircle,
  Send,
  Keyboard,
  Lock,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  DemoRequest,
  DemoRequestStatus,
  FeedbackCategory,
  FeedbackStatus,
  PaymentRecord,
  PaymentStatus,
  Profile,
  StudyTemplate,
  ThemePreference,
  UserFeedback,
  UserPlan,
  UserRole,
  WorkspaceView,
} from '../types';
import { BOOTSTRAP_ADMIN_EMAIL, dbService } from '../services/database';
import { getPlanLabel } from '../services/planFeatures';
import {
  AI_PROVIDER_OPTIONS,
  AiProviderId,
  AiStatusInfo,
  clearUserApiKey,
  detectAiProviderFromKey,
  fetchAiStatus,
  getDefaultModelForProvider,
  getProviderLabel,
  getUserAiSettings,
  maskApiKey,
  saveUserAiSettings,
  submitUserFeedback,
  testAiConnection,
} from '../services/aiService';

interface SettingsViewProps {
  mode?: 'settings' | 'admin';
  profile: Profile;
  theme: ThemePreference;
  onToggleTheme: () => void;
  templates: StudyTemplate[];
  demoRequests: DemoRequest[];
  payments?: PaymentRecord[];
  feedbackItems?: UserFeedback[];
  initialAdminTab?: 'demo' | 'payments' | 'feedback' | 'rbac';
  onOpenAdmin?: () => void;
  onNavigate?: (view: WorkspaceView) => void;
}

interface DispatchPreview {
  requestId: string;
  to: string;
  type: 'APPROVED' | 'REJECTED';
  activationCode?: string;
  subject: string;
  text: string;
  mailtoHref: string;
  emailDispatchedViaServer: boolean;
  emailDispatchNote?: string;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  mode = 'settings',
  profile,
  theme,
  onToggleTheme,
  templates,
  demoRequests,
  payments = [],
  feedbackItems = [],
  initialAdminTab = 'demo',
  onOpenAdmin,
  onNavigate,
}) => {
  // Profile edit & demo code activation
  const [nameInput, setNameInput] = useState(profile.fullName);
  const [schoolLevelInput, setSchoolLevelInput] = useState(profile.schoolLevel || '');
  const [demoCodeInput, setDemoCodeInput] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Admin state
  const [adminTab, setAdminTab] = useState<'demo' | 'payments' | 'feedback' | 'rbac'>(initialAdminTab);
  const [allProfiles, setAllProfiles] = useState<Profile[]>([]);
  const [loadingProfiles, setLoadingProfiles] = useState(false);
  const [reqFilter, setReqFilter] = useState<'ALL' | DemoRequestStatus>('ALL');
  const [reqSearch, setReqSearch] = useState('');
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [dispatchPreview, setDispatchPreview] = useState<DispatchPreview | null>(null);

  // Admin Payment state
  const [paymentFilter, setPaymentFilter] = useState<'ALL' | PaymentStatus>('ALL');
  const [rejectingPayId, setRejectingPayId] = useState<string | null>(null);
  const [rejectPayReason, setRejectPayReason] = useState('');

  // Admin Feedback inbox state
  const [feedbackFilter, setFeedbackFilter] = useState<'ALL' | FeedbackStatus>('ALL');
  const [feedbackNoteDrafts, setFeedbackNoteDrafts] = useState<Record<string, string>>({});

  // Personal AI Key state (multi-provider, stored locally in browser localStorage)
  const initialAiSettings = useMemo(() => getUserAiSettings(), []);
  const [aiKeyInput, setAiKeyInput] = useState(initialAiSettings.apiKey);
  const [aiProviderInput, setAiProviderInput] = useState<AiProviderId>(initialAiSettings.provider);
  const [aiModelInput, setAiModelInput] = useState(initialAiSettings.model);
  const [aiEndpointInput, setAiEndpointInput] = useState(initialAiSettings.customEndpoint);
  const [savedAiKeyPreview, setSavedAiKeyPreview] = useState(() => maskApiKey(initialAiSettings.apiKey));
  const [showAiKey, setShowAiKey] = useState(false);
  const [aiStatus, setAiStatus] = useState<AiStatusInfo>({
    serverConfigured: false,
    userKeyConfigured: initialAiSettings.apiKey.length >= 8,
    envConfigured: false,
    activeSource: initialAiSettings.apiKey.length >= 8 ? 'user' : 'none',
    provider: initialAiSettings.provider,
    detectedProvider: detectAiProviderFromKey(
      initialAiSettings.apiKey,
      initialAiSettings.provider,
      initialAiSettings.customEndpoint
    ),
    model: initialAiSettings.model,
    customEndpoint: initialAiSettings.customEndpoint,
  });
  const [isTestingAi, setIsTestingAi] = useState(false);
  const [aiFeedback, setAiFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Help, FAQ & Feedback state
  const [faqQuery, setFaqQuery] = useState('');
  const [openFaqId, setOpenFaqId] = useState<string | null>('free-plan');
  const [fbCategory, setFbCategory] = useState('SUGGESTION');
  const [fbSubject, setFbSubject] = useState('');
  const [fbMessage, setFbMessage] = useState('');
  const [fbSending, setFbSending] = useState(false);
  const [fbFeedback, setFbFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
    mailtoHref?: string;
  } | null>(null);
  const [guideSteps, setGuideSteps] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(`evo_guide_steps_${profile.userId}`);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  const FAQ_ITEMS = useMemo(
    () => [
      {
        id: 'free-plan',
        q: 'Toutes les fonctionnalités sont-elles vraiment gratuites ?',
        a: 'Oui. La totalité des outils (notes, devoirs, planning algo & IA, flashcards SM-2, statistiques, personnalisation, outils scientifiques/langues et exports) est accessible gratuitement dès la connexion.',
      },
      {
        id: 'ai-privacy',
        q: 'Où est stockée ma clé API personnelle (Gemini, OpenAI, Claude, etc.) ?',
        a: 'Votre clé API reste strictement enregistrée dans le navigateur (localStorage) et n’est jamais écrite dans la base Firestore. Vous pouvez l’effacer en un clic à tout moment.',
      },
      {
        id: 'sm2-srs',
        q: 'Comment fonctionne la répétition espacée (SM-2) des flashcards ?',
        a: 'Chaque réponse (« À revoir », « Difficile », « Bien », « Facile ») ajuste automatiquement la date de prochaine révision et le facteur de facilité pour mémoriser durablement avant vos examens.',
      },
      {
        id: 'offline-sync',
        q: 'Que se passe-t-il si ma connexion Internet coupe pendant une révision ?',
        a: 'Vos préférences d’interface, fiches de formules, vocabulaire, lectures, examens et brouillon rapide restent conservés localement. Vos données Firestore se resynchronisent dès le retour du réseau.',
      },
      {
        id: 'backups-export',
        q: 'Comment sauvegarder ou transférer mes données ?',
        a: 'Rendez-vous dans Historique & Backups pour créer des instantanés, exporter vos notes (.md), flashcards (.csv / .json) ou tout votre espace (.json), puis réimporter en mode Fusionner ou Remplacer.',
      },
      {
        id: 'focus-audio',
        q: 'Le minuteur Focus et l’audio fonctionnent-ils sans compte Spotify ?',
        a: 'Oui. Le minuteur Pomodoro/Deep Work, les sons d’ambiance synthétisés localement (pluie, vent, bruit blanc, 40 Hz) et le lecteur audio local fonctionnent de manière 100 % autonome.',
      },
    ],
    []
  );

  const filteredFaq = useMemo(() => {
    const q = faqQuery.trim().toLowerCase();
    if (!q) return FAQ_ITEMS;
    return FAQ_ITEMS.filter(
      (item) => item.q.toLowerCase().includes(q) || item.a.toLowerCase().includes(q)
    );
  }, [FAQ_ITEMS, faqQuery]);

  const toggleGuideStep = (stepId: string) => {
    setGuideSteps((prev) => {
      const next = { ...prev, [stepId]: !prev[stepId] };
      try {
        localStorage.setItem(`evo_guide_steps_${profile.userId}`, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleSendFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fbSubject.trim().length < 3 || fbMessage.trim().length < 8) {
      setFbFeedback({
        type: 'err',
        text: 'Renseignez un objet (3+ caractères) et un message clair (8+ caractères).',
      });
      return;
    }
    setFbSending(true);
    setFbFeedback(null);
    try {
      await dbService.createFeedback(profile, {
        category: fbCategory as FeedbackCategory,
        subject: fbSubject.trim(),
        message: fbMessage.trim(),
      });
      let mailRes: { sent: boolean; mailtoHref: string } = { sent: false, mailtoHref: '' };
      try {
        mailRes = await submitUserFeedback({
          category: fbCategory,
          subject: fbSubject.trim(),
          message: fbMessage.trim(),
        });
      } catch {
        // Non-blocking: feedback is safely persisted in Firestore
      }
      setFbSubject('');
      setFbMessage('');
      setFbFeedback({
        type: 'ok',
        text: mailRes.sent
          ? 'Message enregistré et transmis par e-mail à l’équipe EVO STUDY. Merci pour votre retour.'
          : 'Retour enregistré dans la base EVO STUDY pour traitement par l’administrateur.',
        mailtoHref: mailRes.mailtoHref || undefined,
      });
    } catch (err: any) {
      setFbFeedback({
        type: 'err',
        text: err?.message || 'Impossible d’enregistrer votre message pour le moment.',
      });
    } finally {
      setFbSending(false);
    }
  };

  useEffect(() => {
    setAdminTab(initialAdminTab);
  }, [initialAdminTab]);

  useEffect(() => {
    if (mode === 'settings') {
      fetchAiStatus().then(setAiStatus).catch(() => {});
    }
  }, [mode]);

  const isAdmin = profile.role === 'ADMIN';
  const isModerator = profile.role === 'MODERATOR' || isAdmin;
  const pendingDemoCount = useMemo(
    () => demoRequests.filter((r) => r.status === 'PENDING').length,
    [demoRequests]
  );
  const pendingPaymentCount = useMemo(
    () => payments.filter((p) => p.status === 'PENDING_VERIFICATION').length,
    [payments]
  );
  const openFeedbackCount = useMemo(
    () => feedbackItems.filter((f) => f.status === 'OPEN').length,
    [feedbackItems]
  );

  useEffect(() => {
    setNameInput(profile.fullName);
    setSchoolLevelInput(profile.schoolLevel || '');
  }, [profile.fullName, profile.schoolLevel]);

  const notify = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 5000);
  };

  const handleSaveAiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = aiKeyInput.trim();
    if (cleaned.length > 0 && cleaned.length < 8) {
      setAiFeedback({ type: 'err', text: 'Clé API trop courte. Vérifiez la clé saisie.' });
      return;
    }
    if (aiProviderInput === 'custom' && !aiEndpointInput.trim().startsWith('https://')) {
      setAiFeedback({
        type: 'err',
        text: 'Pour un fournisseur personnalisé, renseignez une URL HTTPS valide.',
      });
      return;
    }
    saveUserAiSettings({
      apiKey: cleaned,
      provider: aiProviderInput,
      model: aiModelInput.trim(),
      customEndpoint: aiEndpointInput.trim(),
    });
    setSavedAiKeyPreview(maskApiKey(cleaned));
    const status = await fetchAiStatus();
    setAiStatus(status);
    setAiFeedback({
      type: 'ok',
      text: cleaned
        ? `Configuration IA enregistrée localement (${getProviderLabel(status.detectedProvider)}).`
        : 'Clé API personnelle effacée.',
    });
  };

  const handleClearAiKey = async () => {
    clearUserApiKey();
    setAiKeyInput('');
    setAiProviderInput('auto');
    setAiModelInput('');
    setAiEndpointInput('');
    setSavedAiKeyPreview('');
    const status = await fetchAiStatus();
    setAiStatus(status);
    setAiFeedback({ type: 'ok', text: 'Clé et réglages IA supprimés du navigateur.' });
  };

  const handleTestAiConnection = async () => {
    setIsTestingAi(true);
    setAiFeedback(null);
    try {
      const candidate = aiKeyInput.trim();
      const res = await testAiConnection({
        apiKey: candidate || undefined,
        provider: aiProviderInput,
        model: aiModelInput.trim(),
        customEndpoint: aiEndpointInput.trim(),
      });
      setAiFeedback({ type: 'ok', text: res.message });
    } catch (err: any) {
      setAiFeedback({ type: 'err', text: err?.message || 'Échec de la connexion IA.' });
    } finally {
      setIsTestingAi(false);
    }
  };

  const loadProfiles = async () => {
    if (!isAdmin) return;
    setLoadingProfiles(true);
    try {
      const list = await dbService.listAllProfiles();
      setAllProfiles(list);
    } catch (err: any) {
      notify('err', err?.message || 'Impossible de charger les comptes utilisateurs.');
    } finally {
      setLoadingProfiles(false);
    }
  };

  useEffect(() => {
    if (isAdmin && mode === 'admin') {
      loadProfiles();
    }
  }, [isAdmin, mode]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nameInput.trim().length < 2) {
      notify('err', 'Le nom complet doit contenir au moins 2 caractères.');
      return;
    }
    try {
      await dbService.updateProfileInfo(profile.userId, nameInput, schoolLevelInput);
      notify('ok', 'Informations du profil enregistrées.');
    } catch (err: any) {
      notify('err', err?.message || 'Erreur lors de la mise à jour.');
    }
  };

  const handleActivateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const exp = await dbService.activateDemoCode(profile, demoCodeInput);
      setDemoCodeInput('');
      notify('ok', `Accès PREMIUM_DEMO activé jusqu'au ${new Date(exp).toLocaleDateString('fr-FR')}.`);
    } catch (err: any) {
      notify('err', err?.message || 'Code invalide ou expiré.');
    }
  };

  const handleApproveRequest = async (req: DemoRequest) => {
    try {
      const res = await dbService.approveDemoRequest(req, profile.userId);
      setDispatchPreview({
        requestId: req.id,
        to: req.email,
        type: 'APPROVED',
        activationCode: res.activationCode,
        subject: res.subject,
        text: res.text,
        mailtoHref: res.mailtoHref,
        emailDispatchedViaServer: res.emailDispatchedViaServer,
        emailDispatchNote: res.emailDispatchNote,
      });
      notify('ok', `Code ${res.activationCode} généré pour ${req.email}.`);
    } catch (err: any) {
      notify('err', err?.message || 'Erreur lors de l’approbation.');
    }
  };

  const handleRejectRequest = async (req: DemoRequest) => {
    try {
      const res = await dbService.rejectDemoRequest(req, profile.userId, rejectReason);
      setRejectingId(null);
      setRejectReason('');
      setDispatchPreview({
        requestId: req.id,
        to: req.email,
        type: 'REJECTED',
        subject: res.subject,
        text: res.text,
        mailtoHref: res.mailtoHref,
        emailDispatchedViaServer: res.emailDispatchedViaServer,
      });
      notify('ok', `Demande refusée pour ${req.email}.`);
    } catch (err: any) {
      notify('err', err?.message || 'Erreur lors du refus.');
    }
  };

  const copyText = async (text: string, label: string) => {
    await navigator.clipboard.writeText(text);
    notify('ok', `${label} copié dans le presse-papiers.`);
  };

  const handleValidatePayment = async (p: PaymentRecord) => {
    try {
      await dbService.validatePaymentOrder(profile.userId, p);
      notify('ok', `Paiement ${p.orderReference} validé (${p.amountMad} MAD) · Compte passé en PREMIUM.`);
    } catch (err: any) {
      notify('err', err?.message || 'Impossible de valider le paiement.');
    }
  };

  const handleRejectPayment = async (p: PaymentRecord) => {
    try {
      await dbService.rejectPaymentOrder(profile.userId, p, rejectPayReason);
      setRejectingPayId(null);
      setRejectPayReason('');
      notify('ok', `Paiement ${p.orderReference} refusé.`);
    } catch (err: any) {
      notify('err', err?.message || 'Erreur lors du refus.');
    }
  };

  const filteredRequests = useMemo(() => {
    const q = reqSearch.trim().toLowerCase();
    return demoRequests.filter((r) => {
      if (reqFilter !== 'ALL' && r.status !== reqFilter) return false;
      if (
        q &&
        !r.fullName.toLowerCase().includes(q) &&
        !r.email.toLowerCase().includes(q) &&
        !r.schoolOrLevel.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [demoRequests, reqFilter, reqSearch]);

  const filteredPayments = useMemo(() => {
    if (paymentFilter === 'ALL') return payments;
    return payments.filter((p) => p.status === paymentFilter);
  }, [payments, paymentFilter]);

  if (mode === 'admin' && !isAdmin) {
    return (
      <div className="p-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-2">
        <p className="text-sm font-semibold text-[var(--text-primary)]">Accès réservé aux administrateurs</p>
        <p className="text-xs text-[var(--text-secondary)]">
          Seul le compte administrateur ({BOOTSTRAP_ADMIN_EMAIL}) peut valider les demandes de démo et gérer les rôles.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`px-4 py-3 rounded-md border text-xs flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
          }`}
        >
          {feedback.type === 'ok' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {mode === 'settings' && (
        <>
          {/* Account & Theme */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-6 p-6 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-5">
              <div className="border-b border-[var(--border-subtle)] pb-3">
                <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">Profil &amp; Préférences</h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  {profile.email} · Rôle {profile.role} · Plan {profile.plan}
                </p>
              </div>

              <form onSubmit={handleSaveProfile} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Nom complet affiché
                  </label>
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Établissement / Niveau d’études
                  </label>
                  <input
                    type="text"
                    value={schoolLevelInput}
                    onChange={(e) => setSchoolLevelInput(e.target.value)}
                    placeholder="Ex. Terminale, L2 Informatique..."
                    className="w-full px-3 py-2 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] text-sm"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white cursor-pointer"
                  >
                    Enregistrer le profil
                  </button>
                </div>
              </form>

              <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-[var(--text-primary)]">Thème de l’interface</p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Actuel : {theme === 'dark' ? 'Sombre (secondaire)' : 'Anthropic Clair (par défaut)'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="px-3.5 py-2 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-2 hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
                  Basculer
                </button>
              </div>
            </section>

            {/* Accès 100% Gratuit & Code optionnel */}
            <section className="lg:col-span-6 p-6 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-5 flex flex-col justify-between">
              <div className="space-y-5">
                <div className="border-b border-[var(--border-subtle)] pb-3 flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                      Accès &amp; Modules avancés
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Statut actuel : <span className="font-semibold text-[var(--text-primary)]">{getPlanLabel(profile)}</span>
                    </p>
                  </div>
                  {onNavigate && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => onNavigate('customization')}
                        className="px-2.5 py-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
                      >
                        <Palette size={13} /> Studio UI
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('billing')}
                        className="px-2.5 py-1.5 rounded-md bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <CreditCard size={13} /> Soutien libre (MAD)
                      </button>
                    </div>
                  )}
                </div>

                <div className="p-4 rounded-md border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/30 space-y-1.5">
                  <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5">
                    <CheckCircle2 size={14} /> 100 % gratuit — Toutes les fonctionnalités sont débloquées
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    Planning algorithmique &amp; IA, Studio de personnalisation, simulateurs de notes, sauvegardes illimitées et bilan PDF sont disponibles librement dès la connexion.
                  </p>
                </div>

                <form onSubmit={handleActivateCode} className="space-y-2.5 pt-1">
                  <label className="block text-xs font-medium text-[var(--text-secondary)]">
                    Activer un code administratif optionnel (si reçu par e-mail)
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <KeyRound size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                      <input
                        type="text"
                        value={demoCodeInput}
                        onChange={(e) => setDemoCodeInput(e.target.value.toUpperCase())}
                        placeholder="EVO-DEMO-XXXX-XXXX"
                        className="w-full pl-9 pr-3 py-2 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] font-mono text-xs uppercase"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-md text-xs font-medium border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
                    >
                      Valider
                    </button>
                  </div>
                </form>
              </div>

              {isAdmin && onOpenAdmin && (
                <div className="pt-4 border-t border-[var(--border-subtle)] flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                      Console d’administration
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                      {pendingDemoCount} demande(s) · {pendingPaymentCount} reçu(s) en attente
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="px-3.5 py-2 rounded-md text-xs font-semibold bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ShieldCheck size={14} /> Ouvrir Admin
                  </button>
                </div>
              )}
            </section>
          </div>

          {/* Intelligence Artificielle (Multi-Fournisseurs · Toute Clé API) */}
          <section className="p-6 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Sparkles size={16} className="text-[var(--accent-primary)]" />
                  <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                    Intelligence Artificielle (Clé API libre)
                  </h2>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  Compatible avec n’importe quelle clé API (Gemini, OpenAI, Anthropic Claude, Mistral, Groq, OpenRouter ou endpoint compatible OpenAI) pour le Planning IA et le studio Cours → Flashcards. Tous les autres outils fonctionnent sans clé.
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium border ${
                  aiStatus.activeSource === 'user' || aiStatus.activeSource === 'server' || aiStatus.activeSource === 'env'
                    ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                }`}
              >
                {aiStatus.activeSource === 'user'
                  ? `${getProviderLabel(aiStatus.detectedProvider)} · ${savedAiKeyPreview}`
                  : aiStatus.activeSource === 'server'
                  ? 'Clé serveur configurée'
                  : aiStatus.activeSource === 'env'
                  ? 'Clé locale configurée'
                  : 'Non configurée (optionnel)'}
              </span>
            </div>

            <form onSubmit={handleSaveAiKey} className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                <div className="md:col-span-5">
                  <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                    Fournisseur
                  </label>
                  <select
                    value={aiProviderInput}
                    onChange={(e) => setAiProviderInput(e.target.value as AiProviderId)}
                    className="w-full px-3 py-2 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] text-xs"
                  >
                    {AI_PROVIDER_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-7">
                  <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                    Clé API personnelle (détection automatique par préfixe ou choix manuel)
                  </label>
                  <div className="relative">
                    <input
                      type={showAiKey ? 'text' : 'password'}
                      value={aiKeyInput}
                      onChange={(e) => setAiKeyInput(e.target.value)}
                      placeholder="AIza…, sk-…, sk-ant-…, gsk_…, sk-or-…"
                      autoComplete="off"
                      spellCheck={false}
                      className="w-full pl-3 pr-10 py-2 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] font-mono text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAiKey((v) => !v)}
                      aria-label={showAiKey ? 'Masquer la clé' : 'Afficher la clé'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      {showAiKey ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                <div className={aiProviderInput === 'custom' ? 'md:col-span-5' : 'md:col-span-6'}>
                  <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                    Modèle (optionnel — défaut :{' '}
                    <span className="font-mono">
                      {getDefaultModelForProvider(
                        detectAiProviderFromKey(aiKeyInput, aiProviderInput, aiEndpointInput)
                      )}
                    </span>
                    )
                  </label>
                  <input
                    type="text"
                    value={aiModelInput}
                    onChange={(e) => setAiModelInput(e.target.value)}
                    placeholder="Laisser vide pour le modèle recommandé"
                    className="w-full px-3 py-2 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] font-mono text-xs"
                  />
                </div>

                {aiProviderInput === 'custom' && (
                  <div className="md:col-span-7">
                    <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                      URL Endpoint compatible OpenAI (HTTPS)
                    </label>
                    <input
                      type="url"
                      value={aiEndpointInput}
                      onChange={(e) => setAiEndpointInput(e.target.value)}
                      placeholder="https://api.exemple.com/v1/chat/completions"
                      className="w-full px-3 py-2 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] font-mono text-xs"
                    />
                  </div>
                )}

                <div
                  className={`flex flex-wrap items-end gap-2 ${
                    aiProviderInput === 'custom' ? 'md:col-span-12' : 'md:col-span-6'
                  }`}
                >
                  <button
                    type="submit"
                    className="px-3.5 py-2 rounded-md text-xs font-semibold bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white cursor-pointer"
                  >
                    Enregistrer
                  </button>
                  <button
                    type="button"
                    onClick={handleTestAiConnection}
                    disabled={isTestingAi}
                    className="px-3.5 py-2 rounded-md text-xs font-medium border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    {isTestingAi ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                    Tester la clé
                  </button>
                  {(aiStatus.userKeyConfigured || aiKeyInput.trim().length > 0) && (
                    <button
                      type="button"
                      onClick={handleClearAiKey}
                      className="px-3 py-2 rounded-md text-xs font-medium border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-red-600 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 size={13} /> Effacer
                    </button>
                  )}
                </div>
              </div>

              {aiFeedback && (
                <div
                  className={`px-3 py-2 rounded-md border text-xs flex items-center gap-2 ${
                    aiFeedback.type === 'ok'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
                      : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
                  }`}
                >
                  {aiFeedback.type === 'ok' ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
                  <span>{aiFeedback.text}</span>
                </div>
              )}

              <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                Sécurité : votre clé reste stockée uniquement dans votre navigateur (<span className="font-mono">localStorage</span>) et n’est jamais enregistrée dans la base de données Firestore. Ne collez jamais une clé API dans du code source public ou dans une conversation partagée.
              </p>
            </form>
          </section>

          {/* Moderator Section */}
          {isModerator && (
            <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
              <div className="px-6 py-4 border-b border-[var(--border-subtle)]">
                <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">Modération des modèles partagés</h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Rôle MODERATOR / ADMIN · Validez ou masquez les modèles proposés par la communauté
                </p>
              </div>
              {templates.length === 0 ? (
                <div className="p-6 text-center text-xs text-[var(--text-muted)]">Aucun modèle enregistré.</div>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {templates.map((tpl) => (
                    <div key={tpl.id} className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="font-semibold text-[var(--text-primary)]">{tpl.title}</p>
                        <p className="text-[var(--text-secondary)]">
                          Par {tpl.authorName} · {tpl.category} · Statut{' '}
                          <span className="font-mono">{tpl.moderationStatus}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => dbService.moderateTemplate(profile.userId, tpl.id, 'APPROVED', true)}
                          className="px-3 py-1 rounded border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                        >
                          Approuver
                        </button>
                        <button
                          type="button"
                          onClick={() => dbService.moderateTemplate(profile.userId, tpl.id, 'REJECTED', false)}
                          className="px-3 py-1 rounded border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        >
                          Refuser
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Aide, FAQ, Guide rapide & Contacter l'équipe */}
          <section className="p-6 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <HelpCircle size={16} className="text-[var(--accent-primary)]" />
                  <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                    Aide, Guide rapide, Raccourcis &amp; Contact
                  </h2>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  Prenez en main l’espace de travail, consultez la FAQ ou écrivez directement à l’équipe.
                </p>
              </div>
            </div>

            {/* Guide de démarrage + Raccourcis clavier */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-6 space-y-3">
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                  Checklist de prise en main rapide
                </h3>
                <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-md bg-[var(--bg-elevated)]">
                  {[
                    {
                      id: 'subjects',
                      label: 'Créer vos matières, coefficients et objectifs (/20)',
                      view: 'projects' as WorkspaceView,
                    },
                    {
                      id: 'focus',
                      label: 'Lancer une première session Focus sur le tableau de bord',
                      view: 'dashboard' as WorkspaceView,
                    },
                    {
                      id: 'cards',
                      label: 'Rédiger une fiche de cours ou générer des flashcards',
                      view: 'flashcards' as WorkspaceView,
                    },
                    {
                      id: 'plan',
                      label: 'Générer votre planning hebdomadaire équilibré',
                      view: 'planning' as WorkspaceView,
                    },
                  ].map((step) => (
                    <div key={step.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                      <label className="flex items-center gap-2.5 text-xs text-[var(--text-primary)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(guideSteps[step.id])}
                          onChange={() => toggleGuideStep(step.id)}
                          className="accent-[var(--accent-primary)]"
                        />
                        <span className={guideSteps[step.id] ? 'line-through text-[var(--text-muted)]' : ''}>
                          {step.label}
                        </span>
                      </label>
                      {onNavigate && (
                        <button
                          type="button"
                          onClick={() => onNavigate(step.view)}
                          className="text-[11px] text-[var(--accent-primary)] hover:underline shrink-0 cursor-pointer"
                        >
                          Ouvrir
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-6 space-y-3">
                <h3 className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                  <Keyboard size={14} className="text-[var(--accent-primary)]" />
                  Raccourcis clavier utiles
                </h3>
                <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-md bg-[var(--bg-elevated)] text-xs">
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className="text-[var(--text-secondary)]">Ouvrir la palette de commandes globale</span>
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]">
                      Ctrl + K / Cmd + K
                    </span>
                  </div>
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className="text-[var(--text-secondary)]">Retourner une flashcard en révision</span>
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]">
                      Espace / Entrée
                    </span>
                  </div>
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className="text-[var(--text-secondary)]">Noter une flashcard (À revoir → Facile)</span>
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]">
                      Touches 1 à 4
                    </span>
                  </div>
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className="text-[var(--text-secondary)]">Fermer les modales &amp; recherches</span>
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]">
                      Échap
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* FAQ interactive */}
            <div className="space-y-3 pt-4 border-t border-[var(--border-subtle)]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                  Questions fréquentes ({filteredFaq.length})
                </h3>
                <div className="relative w-full sm:w-64">
                  <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type="text"
                    value={faqQuery}
                    onChange={(e) => setFaqQuery(e.target.value)}
                    placeholder="Chercher dans l’aide…"
                    className="w-full pl-8 pr-3 py-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] text-xs"
                  />
                </div>
              </div>

              <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-md bg-[var(--bg-elevated)]">
                {filteredFaq.length === 0 ? (
                  <p className="p-4 text-xs text-center text-[var(--text-muted)]">
                    Aucune question ne correspond à votre recherche.
                  </p>
                ) : (
                  filteredFaq.map((item) => {
                    const isOpen = openFaqId === item.id;
                    return (
                      <div key={item.id}>
                        <button
                          type="button"
                          onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                          className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]/50 cursor-pointer"
                        >
                          <span>{item.q}</span>
                          {isOpen ? (
                            <ChevronUp size={14} className="text-[var(--text-muted)] shrink-0" />
                          ) : (
                            <ChevronDown size={14} className="text-[var(--text-muted)] shrink-0" />
                          )}
                        </button>
                        {isOpen && (
                          <p className="px-4 pb-3 text-xs text-[var(--text-secondary)] leading-relaxed">
                            {item.a}
                          </p>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Confidentialité & Contacter l'équipe */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-4 border-t border-[var(--border-subtle)]">
              <div className="lg:col-span-5 p-4 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2.5">
                <div className="flex items-center gap-2">
                  <Lock size={14} className="text-[var(--accent-primary)]" />
                  <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                    Confidentialité &amp; Stockage transparent
                  </h3>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Vos notes, devoirs, matières, flashcards et sessions Focus sont associés uniquement à votre compte vérifié dans Firestore.
                </p>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Votre clé API IA, vos fichiers audio locaux et vos préférences d’ergonomie (taille du texte, formules, vocabulaire, routine) restent stockés localement sur cet appareil via <span className="font-mono">localStorage</span> / <span className="font-mono">IndexedDB</span>.
                </p>
              </div>

              <form onSubmit={handleSendFeedback} className="lg:col-span-7 space-y-3">
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                  Contacter l’équipe, signaler un bug ou proposer une idée
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <select
                    value={fbCategory}
                    onChange={(e) => setFbCategory(e.target.value)}
                    className="sm:col-span-4 px-3 py-2 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] text-xs"
                  >
                    <option value="SUGGESTION">Suggestion</option>
                    <option value="BUG">Signaler un bug</option>
                    <option value="QUESTION">Question</option>
                    <option value="OTHER">Autre</option>
                  </select>
                  <input
                    type="text"
                    value={fbSubject}
                    onChange={(e) => setFbSubject(e.target.value)}
                    placeholder="Objet de votre message…"
                    className="sm:col-span-8 px-3 py-2 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] text-xs"
                  />
                </div>
                <textarea
                  rows={3}
                  value={fbMessage}
                  onChange={(e) => setFbMessage(e.target.value)}
                  placeholder="Décrivez votre question, suggestion ou anomalie rencontrée…"
                  className="w-full px-3 py-2 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] text-xs"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="submit"
                    disabled={fbSending}
                    className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-white inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {fbSending ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                    {fbSending ? 'Envoi…' : 'Envoyer le message'}
                  </button>
                  {fbFeedback?.mailtoHref && (
                    <a
                      href={fbFeedback.mailtoHref}
                      className="text-xs text-[var(--accent-primary)] hover:underline inline-flex items-center gap-1"
                    >
                      <Mail size={13} /> Ouvrir dans mon client e-mail
                    </a>
                  )}
                </div>

                {fbFeedback && (
                  <div
                    className={`px-3 py-2 rounded-md border text-xs flex items-center gap-2 ${
                      fbFeedback.type === 'ok'
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
                        : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
                    }`}
                  >
                    {fbFeedback.type === 'ok' ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
                    <span>{fbFeedback.text}</span>
                  </div>
                )}
              </form>
            </div>
          </section>

          {/* Mentions Légales, Confidentialité & CGU (#96) */}
          <section className="p-6 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
            <div className="border-b border-[var(--border-subtle)] pb-3">
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                Mentions légales, Confidentialité &amp; Conditions d’utilisation
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Engagements transparents sur vos données d’étude et l’usage gratuit de la plateforme.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-[var(--text-secondary)] leading-relaxed">
              <div className="p-4 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-1.5">
                <p className="font-semibold text-[var(--text-primary)]">1. Éditeur &amp; Accès gratuit</p>
                <p>
                  EVO STUDY est un espace de travail académique accessible gratuitement sans publicité ni revente de données. Les contributions en MAD restent strictement volontaires.
                </p>
              </div>
              <div className="p-4 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-1.5">
                <p className="font-semibold text-[var(--text-primary)]">2. Cloisonnement &amp; RGPD</p>
                <p>
                  Vos collections Firestore sont isolées par votre identifiant unique vérifié (Firebase Auth). Vous pouvez exporter toutes vos données en JSON/CSV ou demander leur suppression à tout moment.
                </p>
              </div>
              <div className="p-4 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-1.5">
                <p className="font-semibold text-[var(--text-primary)]">3. Clés API &amp; Audio local</p>
                <p>
                  Vos clés API personnelles et fichiers musicaux importés restent stockés uniquement dans votre navigateur (localStorage / IndexedDB) et ne sont jamais enregistrés dans Firestore.
                </p>
              </div>
            </div>
          </section>
        </>
      )}

      {/* Admin Console Mode */}
      {mode === 'admin' && isAdmin && (
        <div className="space-y-6">
          <div className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                Administration · Démo, Paiements Maroc (MAD) &amp; RBAC
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Compte administrateur : {BOOTSTRAP_ADMIN_EMAIL} ·{' '}
                <span className="font-mono tabular-nums">{pendingDemoCount}</span> démo(s) ·{' '}
                <span className="font-mono tabular-nums">{pendingPaymentCount}</span> paiement(s) MAD en attente
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-md bg-[var(--bg-hover)] border border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => setAdminTab('demo')}
                className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer ${
                  adminTab === 'demo'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                }`}
              >
                Demandes Démo ({pendingDemoCount})
              </button>
              <button
                type="button"
                onClick={() => setAdminTab('payments')}
                className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer ${
                  adminTab === 'payments'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                }`}
              >
                Paiements MAD ({pendingPaymentCount})
              </button>
              <button
                type="button"
                onClick={() => setAdminTab('feedback')}
                className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer ${
                  adminTab === 'feedback'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                }`}
              >
                Retours &amp; Suggestions ({openFeedbackCount})
              </button>
              <button
                type="button"
                onClick={() => setAdminTab('rbac')}
                className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer ${
                  adminTab === 'rbac'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                }`}
              >
                Comptes &amp; RBAC ({allProfiles.length})
              </button>
            </div>
          </div>

          {/* Email Dispatch Drawer if just approved/rejected */}
          {dispatchPreview && (
            <section className="p-6 rounded-lg border border-[var(--accent-border)] bg-[var(--bg-surface)] space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
                <div>
                  <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                    {dispatchPreview.type === 'APPROVED'
                      ? `Transmission du code à ${dispatchPreview.to}`
                      : `Notification de refus à ${dispatchPreview.to}`}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    {dispatchPreview.emailDispatchedViaServer
                      ? 'E-mail envoyé automatiquement via le serveur et horodaté dans Firestore.'
                      : dispatchPreview.emailDispatchNote ||
                        'Envoi direct prêt via votre client e-mail (mailto) ou copie rapide.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDispatchPreview(null)}
                  className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Fermer
                </button>
              </div>

              {dispatchPreview.activationCode && (
                <div className="p-3 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-between gap-3">
                  <span className="font-mono text-sm font-bold tracking-wider text-[var(--text-primary)]">
                    {dispatchPreview.activationCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(dispatchPreview.activationCode!, 'Code')}
                    className="px-3 py-1.5 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy size={12} /> Copier le code
                  </button>
                </div>
              )}

              <pre className="p-3 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs whitespace-pre-wrap font-sans text-[var(--text-secondary)]">
                {dispatchPreview.text}
              </pre>

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={dispatchPreview.mailtoHref}
                  onClick={() => dbService.markDemoEmailSent(dispatchPreview.requestId)}
                  className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white inline-flex items-center gap-1.5"
                >
                  <Mail size={14} /> Ouvrir dans mon client e-mail (mailto)
                </a>
                <button
                  type="button"
                  onClick={() => copyText(`${dispatchPreview.subject}\n\n${dispatchPreview.text}`, 'E-mail complet')}
                  className="px-4 py-2 rounded-md text-xs font-medium border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy size={14} /> Copier l’e-mail &amp; le code
                </button>
              </div>
            </section>
          )}

          {/* Demo Requests Review */}
          {adminTab === 'demo' && (
          <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  Demandes de démo Premium ({demoRequests.length})
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Acceptez pour générer un code valable 7 jours (accès 14 jours) ou refusez avec motif.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type="text"
                    value={reqSearch}
                    onChange={(e) => setReqSearch(e.target.value)}
                    placeholder="Rechercher..."
                    className="pl-8 pr-3 py-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] text-xs"
                  />
                </div>
                <select
                  value={reqFilter}
                  onChange={(e) => setReqFilter(e.target.value as 'ALL' | DemoRequestStatus)}
                  className="px-3 py-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] text-xs"
                >
                  <option value="ALL">Tous statuts</option>
                  <option value="PENDING">En attente (PENDING)</option>
                  <option value="APPROVED">Approuvées (APPROVED)</option>
                  <option value="REJECTED">Refusées (REJECTED)</option>
                </select>
              </div>
            </div>

            {filteredRequests.length === 0 ? (
              <div className="p-8 text-center text-xs text-[var(--text-muted)]">
                Aucune demande de démo enregistrée pour ce filtre.
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {filteredRequests.map((req) => (
                  <div key={req.id} className="p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-[var(--text-primary)]">
                          {req.fullName}{' '}
                          <span className="font-normal text-[var(--text-muted)]">· {req.email}</span>
                        </p>
                        <p className="text-xs text-[var(--text-secondary)]">
                          {req.schoolOrLevel} ·{' '}
                          <span className="font-mono tabular-nums">
                            {new Date(req.createdAt).toLocaleDateString('fr-FR')}
                          </span>
                          {req.adminNotifiedAt && ' · Alerte admin envoyée'}
                        </p>
                        {req.objective && <p className="text-xs text-[var(--text-muted)]">{req.objective}</p>}
                        {req.activationCode && (
                          <p className="text-xs font-mono text-[var(--accent-primary)]">
                            Code : {req.activationCode}{' '}
                            {req.usedAt
                              ? `· Utilisé le ${new Date(req.usedAt).toLocaleDateString('fr-FR')}`
                              : req.codeExpiresAt
                              ? `· Expire le ${new Date(req.codeExpiresAt).toLocaleDateString('fr-FR')}`
                              : ''}
                            {req.emailSentAt
                              ? ` · E-mail envoyé le ${new Date(req.emailSentAt).toLocaleDateString('fr-FR')}`
                              : ''}
                          </p>
                        )}
                        {req.rejectionReason && (
                          <p className="text-xs text-red-600 dark:text-red-400">Motif : {req.rejectionReason}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-[11px] px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                          {req.status}
                        </span>
                        {req.status === 'PENDING' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleApproveRequest(req)}
                              className="px-3 py-1.5 rounded-md text-xs font-semibold bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white inline-flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 size={13} /> Accepter
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectingId(req.id);
                                setRejectReason('');
                              }}
                              className="px-3 py-1.5 rounded-md text-xs font-medium border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <XCircle size={13} /> Refuser
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {rejectingId === req.id && (
                      <div className="pt-2 flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)]">
                        <input
                          type="text"
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value)}
                          placeholder="Motif du refus (optionnel)..."
                          className="flex-1 min-w-[200px] px-3 py-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleRejectRequest(req)}
                          className="px-3 py-1.5 rounded-md text-xs font-semibold bg-red-600 text-white cursor-pointer"
                        >
                          Confirmer le refus
                        </button>
                        <button
                          type="button"
                          onClick={() => setRejectingId(null)}
                          className="px-3 py-1.5 rounded-md text-xs border border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          Annuler
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
          )}

          {/* Morocco MAD Payments Verification */}
          {adminTab === 'payments' && (
          <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  Paiements Maroc (MAD) ({payments.length})
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Vérifiez la référence CMI, RIB ou Bon espèces, puis validez pour passer le compte en PREMIUM et générer le reçu officiel.
                </p>
              </div>
              <select
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value as 'ALL' | PaymentStatus)}
                className="px-3 py-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] text-xs"
              >
                <option value="ALL">Tous statuts</option>
                <option value="PENDING_VERIFICATION">En vérification</option>
                <option value="PAID">Payés &amp; Validés</option>
                <option value="REJECTED">Refusés</option>
              </select>
            </div>

            {filteredPayments.length === 0 ? (
              <div className="p-8 text-center text-xs text-[var(--text-muted)]">
                Aucune commande de paiement MAD enregistrée pour ce filtre.
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {filteredPayments.map((p) => (
                  <div key={p.id} className="p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-bold text-[var(--text-primary)]">
                            {p.orderReference}
                          </span>
                          <span className="font-mono tabular-nums text-xs font-semibold text-[var(--accent-primary)]">
                            {p.amountMad} MAD ({p.billingCycle === 'ANNUAL' ? 'Annuel' : 'Mensuel'})
                          </span>
                          <span className="text-[11px] font-mono px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                            {p.paymentMethod}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--text-secondary)]">
                          {p.fullName} · <span className="text-[var(--text-muted)]">{p.userEmail}</span> ·{' '}
                          <span className="font-mono tabular-nums">{new Date(p.createdAt).toLocaleString('fr-FR')}</span>
                        </p>
                        {p.proofReference && (
                          <p className="text-xs font-mono text-[var(--text-secondary)]">
                            Justificatif client : {p.proofReference}
                          </p>
                        )}
                        {p.receiptNumber && (
                          <p className="text-xs font-mono text-emerald-700 dark:text-emerald-400">
                            Reçu émis : {p.receiptNumber}
                          </p>
                        )}
                        {p.rejectionReason && (
                          <p className="text-xs text-red-600 dark:text-red-400">Motif : {p.rejectionReason}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-[11px] px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                          {p.status}
                        </span>
                        {p.status === 'PENDING_VERIFICATION' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleValidatePayment(p)}
                              className="px-3 py-1.5 rounded-md text-xs font-semibold bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white inline-flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 size={13} /> Valider &amp; Activer Premium
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectingPayId(p.id);
                                setRejectPayReason('');
                              }}
                              className="px-3 py-1.5 rounded-md text-xs font-medium border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <XCircle size={13} /> Refuser
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {rejectingPayId === p.id && (
                      <div className="pt-2 flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)]">
                        <input
                          type="text"
                          value={rejectPayReason}
                          onChange={(e) => setRejectPayReason(e.target.value)}
                          placeholder="Motif du refus (ex: justificatif illisible ou montant non reçu)..."
                          className="flex-1 min-w-[200px] px-3 py-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleRejectPayment(p)}
                          className="px-3 py-1.5 rounded-md text-xs font-semibold bg-red-600 text-white cursor-pointer"
                        >
                          Confirmer le refus
                        </button>
                        <button
                          type="button"
                          onClick={() => setRejectingPayId(null)}
                          className="px-3 py-1.5 rounded-md text-xs border border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          Annuler
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
          )}

          {/* Feedback & Suggestions Inbox (#99) */}
          {adminTab === 'feedback' && (() => {
            const filteredFb =
              feedbackFilter === 'ALL'
                ? feedbackItems
                : feedbackItems.filter((f) => f.status === feedbackFilter);
            return (
              <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
                <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
                      Retours, Suggestions &amp; Bugs ({feedbackItems.length})
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Messages envoyés depuis Paramètres ou le catalogue Features.
                    </p>
                  </div>
                  <select
                    value={feedbackFilter}
                    onChange={(e) => setFeedbackFilter(e.target.value as 'ALL' | FeedbackStatus)}
                    className="px-3 py-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] text-xs"
                  >
                    <option value="ALL">Tous statuts</option>
                    <option value="OPEN">Ouverts (OPEN)</option>
                    <option value="IN_REVIEW">En cours (IN_REVIEW)</option>
                    <option value="RESOLVED">Résolus (RESOLVED)</option>
                  </select>
                </div>

                {filteredFb.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[var(--text-muted)]">
                    Aucun retour enregistré pour ce filtre.
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {filteredFb.map((fb) => {
                      const noteVal = feedbackNoteDrafts[fb.id] ?? (fb.adminNote || '');
                      return (
                        <div key={fb.id} className="p-5 space-y-2.5 text-xs">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-mono text-[11px] px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                                  {fb.category}
                                </span>
                                <span className="font-semibold text-sm text-[var(--text-primary)]">
                                  {fb.subject}
                                </span>
                              </div>
                              <p className="text-[var(--text-secondary)] mt-1">
                                {fb.userName} ({fb.userEmail}) ·{' '}
                                <span className="font-mono tabular-nums">
                                  {new Date(fb.createdAt).toLocaleString('fr-FR')}
                                </span>
                              </p>
                            </div>
                            <span className="font-mono text-[11px] px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                              {fb.status}
                            </span>
                          </div>

                          <p className="text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap bg-[var(--bg-elevated)] p-3 rounded border border-[var(--border-subtle)]">
                            {fb.message}
                          </p>

                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={noteVal}
                              onChange={(e) =>
                                setFeedbackNoteDrafts((prev) => ({ ...prev, [fb.id]: e.target.value }))
                              }
                              placeholder="Note interne administrateur (optionnel)…"
                              className="flex-1 min-w-[200px] px-3 py-1.5 rounded border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] text-xs"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                await dbService.updateFeedbackStatus(profile.userId, fb.id, 'IN_REVIEW', noteVal);
                                notify('ok', 'Retour marqué en cours de traitement.');
                              }}
                              className="px-3 py-1.5 rounded border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
                            >
                              En cours
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await dbService.updateFeedbackStatus(profile.userId, fb.id, 'RESOLVED', noteVal);
                                notify('ok', 'Retour marqué comme résolu.');
                              }}
                              className="px-3 py-1.5 rounded bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white font-semibold cursor-pointer"
                            >
                              Résolu
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })()}

          {/* RBAC User Management */}
          {adminTab === 'rbac' && (
          <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  Gestion des comptes &amp; Rôles RBAC ({allProfiles.length})
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Attributions STUDENT · MODERATOR · ADMIN et gestion des plans
                </p>
              </div>
              <button
                type="button"
                onClick={loadProfiles}
                disabled={loadingProfiles}
                className="px-3 py-1.5 rounded-md text-xs font-medium border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw size={13} className={loadingProfiles ? 'animate-spin' : ''} /> Actualiser
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[660px]">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-secondary)]">
                    <th className="py-3 px-6">Utilisateur</th>
                    <th className="py-3 px-6">E-mail</th>
                    <th className="py-3 px-6">XP</th>
                    <th className="py-3 px-6">Rôle</th>
                    <th className="py-3 px-6">Plan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                  {allProfiles.map((u) => (
                    <tr key={u.id} className="hover:bg-[var(--bg-hover)]/60">
                      <td className="py-3 px-6 font-medium text-[var(--text-primary)]">{u.fullName}</td>
                      <td className="py-3 px-6 text-[var(--text-secondary)]">{u.email}</td>
                      <td className="py-3 px-6 font-mono tabular-nums text-[var(--text-primary)]">{u.xp}</td>
                      <td className="py-3 px-6">
                        <select
                          value={u.role}
                          onChange={async (e) => {
                            const role = e.target.value as UserRole;
                            await dbService.updateUserRoleAndPlan(profile.userId, u.id, { role });
                            setAllProfiles((prev) => prev.map((p) => (p.id === u.id ? { ...p, role } : p)));
                          }}
                          className="px-2 py-1 rounded border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] text-xs"
                        >
                          <option value="STUDENT">STUDENT</option>
                          <option value="MODERATOR">MODERATOR</option>
                          <option value="ADMIN">ADMIN</option>
                        </select>
                      </td>
                      <td className="py-3 px-6">
                        <select
                          value={u.plan}
                          onChange={async (e) => {
                            const plan = e.target.value as UserPlan;
                            await dbService.updateUserRoleAndPlan(profile.userId, u.id, { plan });
                            setAllProfiles((prev) => prev.map((p) => (p.id === u.id ? { ...p, plan } : p)));
                          }}
                          className="px-2 py-1 rounded border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] text-xs"
                        >
                          <option value="FREE">FREE</option>
                          <option value="PREMIUM_DEMO">PREMIUM_DEMO</option>
                          <option value="PREMIUM">PREMIUM</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          )}
        </div>
      )}
    </div>
  );
};
