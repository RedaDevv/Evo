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
} from 'lucide-react';
import {
  DemoRequest,
  DemoRequestStatus,
  Profile,
  StudyTemplate,
  ThemePreference,
  UserPlan,
  UserRole,
} from '../types';
import { dbService } from '../services/database';

interface SettingsViewProps {
  profile: Profile;
  theme: ThemePreference;
  onToggleTheme: () => void;
  templates: StudyTemplate[];
  demoRequests: DemoRequest[];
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
  profile,
  theme,
  onToggleTheme,
  templates,
  demoRequests,
}) => {
  // Profile edit & demo code activation
  const [nameInput, setNameInput] = useState(profile.fullName);
  const [demoCodeInput, setDemoCodeInput] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Admin state
  const [allProfiles, setAllProfiles] = useState<Profile[]>([]);
  const [loadingProfiles, setLoadingProfiles] = useState(false);
  const [reqFilter, setReqFilter] = useState<'ALL' | DemoRequestStatus>('ALL');
  const [reqSearch, setReqSearch] = useState('');
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [dispatchPreview, setDispatchPreview] = useState<DispatchPreview | null>(null);

  const isAdmin = profile.role === 'ADMIN';
  const isModerator = profile.role === 'MODERATOR' || isAdmin;

  const notify = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 5000);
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
    if (isAdmin) loadProfiles();
  }, [isAdmin]);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nameInput.trim().length < 2) {
      notify('err', 'Le nom complet doit contenir au moins 2 caractères.');
      return;
    }
    try {
      await dbService.updateProfileName(profile.userId, nameInput);
      notify('ok', 'Nom de profil mis à jour.');
    } catch (err: any) {
      notify('err', err?.message || 'Erreur lors de la mise à jour.');
    }
  };

  const handleActivateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const exp = await dbService.activateDemoCode(profile, demoCodeInput);
      setDemoCodeInput('');
      notify(
        'ok',
        `Accès PREMIUM_DEMO activé jusqu'au ${new Date(exp).toLocaleDateString('fr-FR')}.`
      );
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

      {/* Account & Theme */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 p-6 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
            <h2 className="font-display text-base font-semibold">Profil & Préférences</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {profile.email} · Rôle {profile.role} · Plan {profile.plan}
            </p>
          </div>

          <form onSubmit={handleSaveName} className="space-y-3">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Nom complet affiché
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="flex-1 px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-md text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
              >
                Enregistrer
              </button>
            </div>
          </form>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-900 dark:text-slate-100">Thème de l’interface</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Actuel : {theme === 'dark' ? 'Sombre (ardoise)' : 'Clair (blanc cassé)'}
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              className="px-3.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
              Basculer
            </button>
          </div>
        </section>

        {/* Plan & Code Activation */}
        <section className="lg:col-span-6 p-6 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
            <h2 className="font-display text-base font-semibold">Abonnement & Code Démo Premium</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Statut actuel : <span className="font-mono font-semibold">{profile.plan}</span>
              {profile.plan === 'PREMIUM_DEMO' && profile.demoExpiresAt
                ? ` · Expire le ${new Date(profile.demoExpiresAt).toLocaleDateString('fr-FR')}`
                : ''}
            </p>
          </div>

          <form onSubmit={handleActivateCode} className="space-y-3">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Activer un code démo reçu par e-mail
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <KeyRound size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={demoCodeInput}
                  onChange={(e) => setDemoCodeInput(e.target.value.toUpperCase())}
                  placeholder="EVO-DEMO-XXXXXX-2026"
                  className="w-full pl-9 pr-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs uppercase"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-md text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer whitespace-nowrap"
              >
                Activer
              </button>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Le code est personnel et doit correspondre à votre adresse ({profile.email}).
            </p>
          </form>
        </section>
      </div>

      {/* Moderator Section */}
      {isModerator && (
        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
            <h3 className="font-display text-base font-semibold">Modération des modèles partagés</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Rôle MODERATOR / ADMIN · Validez ou masquez les modèles proposés par la communauté
            </p>
          </div>
          {templates.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">Aucun modèle enregistré.</div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {templates.map((tpl) => (
                <div key={tpl.id} className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">{tpl.title}</p>
                    <p className="text-slate-500 dark:text-slate-400">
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

      {/* Admin Console */}
      {isAdmin && (
        <div className="space-y-6">
          {/* Email Dispatch Drawer if just approved/rejected */}
          {dispatchPreview && (
            <section className="p-6 rounded-lg border border-indigo-600/40 bg-white dark:bg-slate-900 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                <div>
                  <h3 className="font-display text-sm font-semibold">
                    {dispatchPreview.type === 'APPROVED'
                      ? `Transmission du code à ${dispatchPreview.to}`
                      : `Notification de refus à ${dispatchPreview.to}`}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {dispatchPreview.emailDispatchedViaServer
                      ? 'E-mail envoyé automatiquement via le serveur et horodaté dans Firestore.'
                      : dispatchPreview.emailDispatchNote ||
                        'Envoi direct prêt via votre client e-mail (mailto) ou copie rapide.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDispatchPreview(null)}
                  className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                >
                  Fermer
                </button>
              </div>

              {dispatchPreview.activationCode && (
                <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                  <span className="font-mono text-sm font-bold tracking-wider">
                    {dispatchPreview.activationCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(dispatchPreview.activationCode!, 'Code')}
                    className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy size={12} /> Copier le code
                  </button>
                </div>
              )}

              <pre className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs whitespace-pre-wrap font-sans text-slate-700 dark:text-slate-300">
                {dispatchPreview.text}
              </pre>

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={dispatchPreview.mailtoHref}
                  onClick={() => dbService.markDemoEmailSent(dispatchPreview.requestId)}
                  className="px-4 py-2 rounded-md text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white inline-flex items-center gap-1.5"
                >
                  <Mail size={14} /> Ouvrir dans mon client e-mail (mailto)
                </a>
                <button
                  type="button"
                  onClick={() => copyText(`${dispatchPreview.subject}\n\n${dispatchPreview.text}`, 'E-mail complet')}
                  className="px-4 py-2 rounded-md text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy size={14} /> Copier l’e-mail & le code
                </button>
              </div>
            </section>
          )}

          {/* Demo Requests Review */}
          <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-semibold">
                  Demandes de démo Premium ({demoRequests.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Acceptez pour générer un code valable 7 jours (accès 14 jours) ou refusez avec motif.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={reqSearch}
                    onChange={(e) => setReqSearch(e.target.value)}
                    placeholder="Rechercher..."
                    className="pl-8 pr-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                </div>
                <select
                  value={reqFilter}
                  onChange={(e) => setReqFilter(e.target.value as 'ALL' | DemoRequestStatus)}
                  className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  <option value="ALL">Tous statuts</option>
                  <option value="PENDING">En attente (PENDING)</option>
                  <option value="APPROVED">Approuvées (APPROVED)</option>
                  <option value="REJECTED">Refusées (REJECTED)</option>
                </select>
              </div>
            </div>

            {filteredRequests.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Aucune demande de démo enregistrée pour ce filtre.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredRequests.map((req) => (
                  <div key={req.id} className="p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {req.fullName}{' '}
                          <span className="font-normal text-slate-500 dark:text-slate-400">· {req.email}</span>
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          {req.schoolOrLevel} ·{' '}
                          <span className="font-mono tabular-nums">
                            {new Date(req.createdAt).toLocaleDateString('fr-FR')}
                          </span>
                        </p>
                        {req.objective && (
                          <p className="text-xs text-slate-500 dark:text-slate-400">{req.objective}</p>
                        )}
                        {req.activationCode && (
                          <p className="text-xs font-mono text-indigo-600 dark:text-indigo-400">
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
                        <span className="font-mono text-[11px] px-2 py-1 rounded border border-slate-200 dark:border-slate-700">
                          {req.status}
                        </span>
                        {req.status === 'PENDING' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleApproveRequest(req)}
                              className="px-3 py-1.5 rounded-md text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white inline-flex items-center gap-1 cursor-pointer"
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
                      <div className="pt-2 flex flex-wrap items-center gap-2 border-t border-slate-100 dark:border-slate-800">
                        <input
                          type="text"
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value)}
                          placeholder="Motif du refus (optionnel)..."
                          className="flex-1 min-w-[200px] px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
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
                          className="px-3 py-1.5 rounded-md text-xs border border-slate-300 dark:border-slate-700 cursor-pointer"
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

          {/* RBAC User Management */}
          <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-base font-semibold">
                  Gestion des comptes & Rôles RBAC ({allProfiles.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Attributions STUDENT · MODERATOR · ADMIN et gestion des plans
                </p>
              </div>
              <button
                type="button"
                onClick={loadProfiles}
                disabled={loadingProfiles}
                className="px-3 py-1.5 rounded-md text-xs font-medium border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw size={13} className={loadingProfiles ? 'animate-spin' : ''} /> Actualiser
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[660px]">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-6">Utilisateur</th>
                    <th className="py-3 px-6">E-mail</th>
                    <th className="py-3 px-6">XP</th>
                    <th className="py-3 px-6">Rôle</th>
                    <th className="py-3 px-6">Plan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  {allProfiles.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-6 font-medium text-slate-900 dark:text-slate-100">
                        {u.fullName}
                      </td>
                      <td className="py-3 px-6 text-slate-600 dark:text-slate-300">{u.email}</td>
                      <td className="py-3 px-6 font-mono tabular-nums">{u.xp}</td>
                      <td className="py-3 px-6">
                        <select
                          value={u.role}
                          onChange={async (e) => {
                            const role = e.target.value as UserRole;
                            await dbService.updateUserRoleAndPlan(profile.userId, u.id, { role });
                            setAllProfiles((prev) => prev.map((p) => (p.id === u.id ? { ...p, role } : p)));
                          }}
                          className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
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
                          className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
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
        </div>
      )}
    </div>
  );
};
