import React, { useState } from 'react';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Mail,
  Sun,
  Moon,
} from 'lucide-react';
import { User as FirebaseUser } from 'firebase/auth';
import { dbService, translateAuthError } from '../../services/database';
import { ThemePreference } from '../../types';
import { LandingPage } from './LandingPage';
import { LegalModal } from './LegalModal';
import { DemoRequestModal } from './DemoRequestModal';

interface AuthScreenProps {
  theme: ThemePreference;
  onToggleTheme: () => void;
  currentFirebaseUser: FirebaseUser | null;
  onAuthSuccess: (user: FirebaseUser, pendingDemoCode?: string) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  theme,
  onToggleTheme,
  currentFirebaseUser,
  onAuthSuccess,
}) => {
  const [showLanding, setShowLanding] = useState(!currentFirebaseUser);
  const [activeTab, setActiveTab] = useState<'login' | 'signup' | 'activate'>('login');
  const [showForgotPassword, setShowForgotPassword] = useState(false);

  const [fullName, setFullName] = useState('');
  const [schoolLevel, setSchoolLevel] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [demoCode, setDemoCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');

  const [legalModalType, setLegalModalType] = useState<'privacy' | 'terms' | null>(null);
  const [isDemoRequestOpen, setIsDemoRequestOpen] = useState(false);

  const handleStartAuth = (tab: 'login' | 'signup' | 'activate') => {
    setActiveTab(tab);
    setShowForgotPassword(false);
    setError('');
    setInfoMessage('');
    setShowLanding(false);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    setIsLoading(true);
    try {
      const user = await dbService.login(email, password, rememberMe);
      onAuthSuccess(user, activeTab === 'activate' ? demoCode.trim() : undefined);
    } catch (err) {
      setError(translateAuthError(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');

    if (fullName.trim().length < 2) {
      setError('Veuillez saisir votre nom complet (minimum 2 caractères).');
      return;
    }
    if (password.length < 6) {
      setError('Le mot de passe doit contenir au moins 6 caractères.');
      return;
    }
    if (password !== confirmPassword) {
      setError('La confirmation du mot de passe ne correspond pas.');
      return;
    }
    if (!acceptedTerms) {
      setError('Veuillez accepter les conditions d’utilisation et la politique de confidentialité.');
      return;
    }

    setIsLoading(true);
    try {
      const user = await dbService.signup(fullName, email, password, schoolLevel);
      onAuthSuccess(user, demoCode.trim() || undefined);
    } catch (err) {
      setError(translateAuthError(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setInfoMessage('');
    setIsLoading(true);
    try {
      const user = await dbService.loginWithGoogle();
      onAuthSuccess(user, activeTab === 'activate' ? demoCode.trim() : undefined);
    } catch (err) {
      setError(translateAuthError(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    if (!email.trim()) {
      setError('Saisissez votre adresse e-mail pour recevoir le lien de réinitialisation.');
      return;
    }
    setIsLoading(true);
    try {
      await dbService.resetPassword(email);
      setInfoMessage(`Un lien de réinitialisation a été envoyé à ${email.trim()}.`);
    } catch (err) {
      setError(translateAuthError(err));
    } finally {
      setIsLoading(false);
    }
  };

  if (showLanding) {
    return (
      <LandingPage
        theme={theme}
        onToggleTheme={onToggleTheme}
        onStartAuth={handleStartAuth}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex flex-col">
      <div className="px-6 py-4 border-b border-[var(--border)] bg-[var(--surface)] flex items-center justify-between">
        <button
          type="button"
          onClick={() => setShowLanding(true)}
          className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
        >
          <ArrowLeft size={15} /> Retour à l’accueil
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-[var(--border)] text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer"
        >
          {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
          {theme === 'dark' ? 'Clair' : 'Sombre'}
        </button>
      </div>

      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-[var(--surface)] border border-[var(--border)] rounded-lg p-6 sm:p-8 space-y-6">
          <div className="space-y-1">
            <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text)]">
              EVO STUDY
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Authentification sécurisée via Firebase · Aucun accès factice
            </p>
          </div>

          {/* Tabs */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-md bg-[var(--surface-muted)] border border-[var(--border)]">
            <button
              type="button"
              onClick={() => {
                setActiveTab('login');
                setShowForgotPassword(false);
                setError('');
                setInfoMessage('');
              }}
              className={`py-2 px-2 rounded text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'login'
                  ? 'bg-[var(--surface)] text-[var(--text)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              Connexion
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('signup');
                setShowForgotPassword(false);
                setError('');
                setInfoMessage('');
              }}
              className={`py-2 px-2 rounded text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'signup'
                  ? 'bg-[var(--surface)] text-[var(--text)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              Inscription
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('activate');
                setShowForgotPassword(false);
                setError('');
                setInfoMessage('');
              }}
              className={`py-2 px-2 rounded text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'activate'
                  ? 'bg-[var(--surface)] text-[var(--text)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              Code démo
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs flex items-start gap-2">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {infoMessage && (
            <div className="p-3 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 text-xs flex items-start gap-2">
              <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
              <span>{infoMessage}</span>
            </div>
          )}

          {showForgotPassword ? (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-[var(--text)]">
                  Réinitialiser votre mot de passe
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Entrez l’adresse e-mail associée à votre compte.
                </p>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text)] mb-1.5">
                  Adresse e-mail
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="etudiant@universite.fr"
                  className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setShowForgotPassword(false)}
                  className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  Retour à la connexion
                </button>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-white inline-flex items-center gap-2 cursor-pointer"
                >
                  {isLoading ? <Loader2 size={14} className="animate-spin" /> : <Mail size={14} />}
                  Envoyer le lien
                </button>
              </div>
            </form>
          ) : activeTab === 'signup' ? (
            <form onSubmit={handleSignupSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--text)] mb-1.5">
                  Nom complet
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Camille Martin"
                  className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text)] mb-1.5">
                  Établissement / Niveau (optionnel)
                </label>
                <input
                  type="text"
                  value={schoolLevel}
                  onChange={(e) => setSchoolLevel(e.target.value)}
                  placeholder="Ex. Terminale, L2 Droit, Prépa MPSI"
                  className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text)] mb-1.5">
                  Adresse e-mail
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
                  Mot de passe
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 caractères"
                    className="w-full pl-3 pr-10 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label="Afficher ou masquer le mot de passe"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text)] mb-1.5">
                  Confirmer le mot de passe
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Répétez le mot de passe"
                  className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />
              </div>

              <label className="flex items-start gap-2.5 text-xs text-[var(--text-muted)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-0.5 rounded border-[var(--border)] accent-[var(--accent)]"
                />
                <span>
                  J’accepte les{' '}
                  <button
                    type="button"
                    onClick={() => setLegalModalType('terms')}
                    className="text-[var(--accent-ink)] hover:underline font-medium cursor-pointer"
                  >
                    Conditions d’utilisation
                  </button>{' '}
                  et la{' '}
                  <button
                    type="button"
                    onClick={() => setLegalModalType('privacy')}
                    className="text-[var(--accent-ink)] hover:underline font-medium cursor-pointer"
                  >
                    Politique de confidentialité
                  </button>
                  .
                </span>
              </label>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-2.5 px-4 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-white flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {isLoading && <Loader2 size={14} className="animate-spin" />}
                Créer mon compte
              </button>
            </form>
          ) : (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              {activeTab === 'activate' && (
                <div className="p-3.5 rounded-md bg-[var(--surface-muted)] border border-[var(--border)] space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text)]">
                    <KeyRound size={15} className="text-[var(--accent)]" />
                    Activer un code démo Premium
                  </div>
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                    Connectez-vous avec l’adresse e-mail approuvée puis saisissez votre code pour débloquer 14 jours
                    d’accès <span className="font-mono">PREMIUM_DEMO</span>.
                  </p>
                  <div>
                    <label className="block text-xs font-medium text-[var(--text)] mb-1">
                      Code d’activation
                    </label>
                    <input
                      type="text"
                      required={activeTab === 'activate'}
                      value={demoCode}
                      onChange={(e) => setDemoCode(e.target.value.toUpperCase())}
                      placeholder="EVO-DEMO-XXXXXX-2026"
                      className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono text-sm text-[var(--text)] uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[var(--text)] mb-1.5">
                  Adresse e-mail
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="etudiant@universite.fr"
                  className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-[var(--text)]">
                    Mot de passe
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowForgotPassword(true)}
                    className="text-xs text-[var(--accent-ink)] hover:underline cursor-pointer"
                  >
                    Mot de passe oublié ?
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Votre mot de passe"
                    className="w-full pl-3 pr-10 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label="Afficher ou masquer le mot de passe"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-[var(--text-muted)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-[var(--border)] accent-[var(--accent)]"
                />
                Rester connecté sur cet appareil
              </label>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-2.5 px-4 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-white flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {isLoading && <Loader2 size={14} className="animate-spin" />}
                {activeTab === 'activate' ? 'Connexion et activation du code' : 'Se connecter'}
              </button>
            </form>
          )}

          {!showForgotPassword && (
            <>
              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-[var(--border)]" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="bg-[var(--surface)] px-3 text-[var(--text-muted)]">
                    ou
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isLoading}
                className="w-full py-2.5 px-4 rounded-md border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-xs font-medium text-[var(--text)] transition-colors cursor-pointer"
              >
                Continuer avec Google
              </button>

              <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between text-xs">
                <span className="text-[var(--text-muted)]">Pas encore de code ?</span>
                <button
                  type="button"
                  onClick={() => setIsDemoRequestOpen(true)}
                  className="font-semibold text-[var(--accent-ink)] hover:underline cursor-pointer"
                >
                  Demander une démo Premium gratuite
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      <LegalModal
        isOpen={Boolean(legalModalType)}
        onClose={() => setLegalModalType(null)}
        type={legalModalType || 'privacy'}
      />
      <DemoRequestModal
        isOpen={isDemoRequestOpen}
        onClose={() => setIsDemoRequestOpen(false)}
        defaultEmail={email}
        defaultName={fullName}
      />
    </div>
  );
};
