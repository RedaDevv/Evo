import React, { useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp, Sun, Moon, Check } from 'lucide-react';
import { LegalModal } from './LegalModal';
import { DemoRequestModal } from './DemoRequestModal';
import { ThemePreference } from '../../types';

interface LandingPageProps {
  theme: ThemePreference;
  onToggleTheme: () => void;
  onStartAuth: (tab: 'login' | 'signup' | 'activate') => void;
}

const MODULES = [
  {
    index: '01.',
    title: 'Tableau de bord & Focus',
    summary:
      'Suivez votre temps d’étude du jour, votre série active et vos révisions prioritaires. Lancez des sessions chronométrées 25/5, 50/10 ou personnalisées avec ambiance sonore ou Spotify.',
    detail: 'Enregistrement automatique dans studySessions et attribution d’XP.',
  },
  {
    index: '02.',
    title: 'Projets, Matières & Modèles',
    summary:
      'Organisez vos unités d’enseignement avec objectif hebdomadaire en heures, tableau Kanban à quatre colonnes, vue liste filtrable et modèles clonables en un clic.',
    detail: 'Colonnes À faire · En cours · En révision · Terminé / Maîtrisé.',
  },
  {
    index: '03.',
    title: 'Flashcards à répétition espacée',
    summary:
      'Créez vos paquets par matière avec prise en charge de formules et extraits de code. Planification SM-2 calculée sur quatre niveaux d’évaluation.',
    detail: 'Raccourcis clavier et calcul automatique de la prochaine échéance.',
  },
  {
    index: '04.',
    title: 'Statistiques & Heatmap annuelle',
    summary:
      'Visualisez l’évolution quotidienne et hebdomadaire filtrable par matière, la répartition du temps investi et votre assiduité sur les 12 derniers mois.',
    detail: 'Agrégation directe sur vos sessions et tâches enregistrées.',
  },
  {
    index: '05.',
    title: 'Classement, Historique & Sauvegardes',
    summary:
      'Comparez votre progression sur la semaine, le mois ou le classement général, consultez le journal horodaté et exportez vos données en JSON ou CSV.',
    detail: 'Restauration d’instantanés Firestore et import JSON vérifié.',
  },
];

const FAQ_ITEMS = [
  {
    q: 'Comment fonctionne l’accès à la démo Premium gratuite ?',
    a: 'Cliquez sur « Demander une démo Premium gratuite » et indiquez votre nom, votre adresse e-mail et votre établissement. Un administrateur examine la demande, génère un code unique valable 7 jours et vous le transmet par e-mail. Ce code active le plan PREMIUM_DEMO pendant 14 jours.',
  },
  {
    q: 'Existe-t-il une connexion démo instantanée sans compte ?',
    a: 'Non. Pour garantir la persistance réelle de vos matières, sessions et flashcards dans Cloud Firestore, l’accès à EVO STUDY nécessite un compte vérifié ou l’activation d’un code démo approuvé.',
  },
  {
    q: 'Puis-je récupérer et sauvegarder toutes mes données ?',
    a: 'Oui. L’onglet Historique & Sauvegardes permet de créer des instantanés datés dans Firestore, de les restaurer en un clic, et d’exporter vos tâches, sessions et paquets aux formats JSON et CSV.',
  },
  {
    q: 'Comment fonctionnent les rôles STUDENT, MODERATOR et ADMIN ?',
    a: 'Chaque nouveau compte reçoit le rôle STUDENT. Les modérateurs valident la publication des modèles partagés, et les administrateurs examinent les demandes de démo Premium et gèrent les rôles depuis les Paramètres.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({ theme, onToggleTheme, onStartAuth }) => {
  const [legalModalType, setLegalModalType] = useState<'privacy' | 'terms' | null>(null);
  const [isDemoModalOpen, setIsDemoModalOpen] = useState(false);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0F172A] text-[#0F172A] dark:text-[#F8FAFC]">
      {/* 3-Zone Top Bar Contract */}
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            EVO STUDY
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#modules" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Modules
            </a>
            <a href="#workflow" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Fonctionnement
            </a>
            <a href="#acces" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Accès
            </a>
            <a href="#faq" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onStartAuth('login')}
              className="px-4 py-2 rounded-md text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Connexion
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="max-w-6xl mx-auto px-6">
        {/* Hero */}
        <section className="py-16 md:py-20 border-b border-slate-200 dark:border-slate-800">
          <div className="flex justify-end mb-6">
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
              {theme === 'dark' ? 'Thème clair' : 'Thème sombre'}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-7 space-y-6">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Plateforme académique · Synchronisation Firebase · Répétition espacée SM-2
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-[1.12] [text-wrap:balance]">
                Organisez vos matières, révisions et sessions de travail sans distraction.
              </h1>
              <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                EVO STUDY rassemble dans un espace de travail structuré votre suivi de tâches Kanban, vos
                chronomètres Focus, vos flashcards à répétition espacée et vos sauvegardes cloud portables.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onStartAuth('login')}
                  className="px-5 py-2.5 rounded-md text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Connexion <ArrowRight size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => setIsDemoModalOpen(true)}
                  className="px-5 py-2.5 rounded-md text-sm font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Demander une démo Premium gratuite
                </button>
                <button
                  type="button"
                  onClick={() => onStartAuth('activate')}
                  className="px-4 py-2.5 rounded-md text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:underline transition-colors cursor-pointer whitespace-nowrap"
                >
                  Activer un code démo
                </button>
              </div>
            </div>

            {/* Structured Workspace Preview */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Aperçu de l’espace de travail
                </span>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  Focus · 25:00
                </span>
              </div>
              <div className="p-5 space-y-4">
                <div className="grid grid-cols-3 gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Étude du jour</p>
                    <p className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                      2h 15m
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Cartes dues</p>
                    <p className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                      18
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Série</p>
                    <p className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                      6 j
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Tâches actives par matière
                  </p>
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-md">
                    <div className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          Analyse réelle — Chapitre 4
                        </p>
                        <p className="text-slate-500 dark:text-slate-400">Mathématiques · Haute priorité</p>
                      </div>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">45 min</span>
                    </div>
                    <div className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          Fiches structures de graphes
                        </p>
                        <p className="text-slate-500 dark:text-slate-400">Algorithmique · En révision</p>
                      </div>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">30 min</span>
                    </div>
                    <div className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          Paquet droit administratif
                        </p>
                        <p className="text-slate-500 dark:text-slate-400">Droit public · Flashcards SM-2</p>
                      </div>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">12 cartes</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Modules Section */}
        <section id="modules" className="py-16 border-b border-slate-200 dark:border-slate-800 space-y-8">
          <div className="max-w-2xl space-y-2">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Modules intégrés et persistés en base de données
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Chaque module synchronise vos modifications en temps réel avec Cloud Firestore et alimente votre
              historique d’activité.
            </p>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900">
            {MODULES.map((m) => (
              <div key={m.index} className="p-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                <div className="md:col-span-4 flex items-baseline gap-3">
                  <span className="font-mono tabular-nums text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                    {m.index}
                  </span>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    {m.title}
                  </h3>
                </div>
                <div className="md:col-span-5">
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{m.summary}</p>
                </div>
                <div className="md:col-span-3 md:text-right">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{m.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Workflow & Demo Access Section */}
        <section id="workflow" className="py-16 border-b border-slate-200 dark:border-slate-800">
          <div id="acces" className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-3">
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Accès par compte vérifié ou code démo Premium
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Aucun accès factice sans base de données. Choisissez l’ouverture immédiate d’un compte gratuit ou
                demandez un code d’évaluation Premium validé par un administrateur.
              </p>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="p-6 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between space-y-5">
                <div className="space-y-3">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Compte Standard · FREE</p>
                  <h3 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                    Accès complet immédiat
                  </h3>
                  <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                    <li className="flex items-center gap-2">
                      <Check size={14} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                      Matières, Kanban et vue liste
                    </li>
                    <li className="flex items-center gap-2">
                      <Check size={14} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                      Chronomètre Focus et sons d’ambiance
                    </li>
                    <li className="flex items-center gap-2">
                      <Check size={14} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                      Flashcards SM-2 et exports JSON / CSV
                    </li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => onStartAuth('signup')}
                  className="w-full py-2.5 px-4 rounded-md text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Créer un compte
                </button>
              </div>

              <div className="p-6 rounded-lg border border-indigo-600/40 dark:border-indigo-500/50 bg-white dark:bg-slate-900 flex flex-col justify-between space-y-5">
                <div className="space-y-3">
                  <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                    Démo Premium · 14 jours sur code
                  </p>
                  <h3 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                    Évaluation sur invitation
                  </h3>
                  <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                    <li className="flex items-center gap-2">
                      <Check size={14} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                      Demande vérifiée sous statut PENDING
                    </li>
                    <li className="flex items-center gap-2">
                      <Check size={14} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                      Code personnel valable 7 jours par e-mail
                    </li>
                    <li className="flex items-center gap-2">
                      <Check size={14} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                      Déblocage PREMIUM_DEMO pendant 14 jours
                    </li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => setIsDemoModalOpen(true)}
                  className="w-full py-2.5 px-4 rounded-md text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition-colors cursor-pointer"
                >
                  Demander une démo Premium gratuite
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="py-16 space-y-6">
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Questions fréquentes
          </h2>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    className="w-full px-6 py-4 flex items-center justify-between text-left gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                  >
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{item.q}</span>
                    {isOpen ? (
                      <ChevronUp size={16} className="text-slate-500 shrink-0" />
                    ) : (
                      <ChevronDown size={16} className="text-slate-500 shrink-0" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="px-6 pb-5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-6xl mx-auto px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span>© 2026 EVO STUDY · Plateforme d’organisation académique</span>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => setLegalModalType('privacy')}
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
            >
              Politique de confidentialité
            </button>
            <button
              type="button"
              onClick={() => setLegalModalType('terms')}
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
            >
              Conditions d’utilisation
            </button>
          </div>
        </div>
      </footer>

      <LegalModal
        isOpen={Boolean(legalModalType)}
        onClose={() => setLegalModalType(null)}
        type={legalModalType || 'privacy'}
      />
      <DemoRequestModal isOpen={isDemoModalOpen} onClose={() => setIsDemoModalOpen(false)} />
    </div>
  );
};
