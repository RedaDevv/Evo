import React, { useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp, Sun, Moon, Check } from 'lucide-react';
import { LegalModal } from './LegalModal';
import { DemoRequestModal } from './DemoRequestModal';
import { ContactModal } from './ContactModal';
import { ThemePreference } from '../../types';

interface LandingPageProps {
  theme: ThemePreference;
  onToggleTheme: () => void;
  onStartAuth: (tab: 'login' | 'signup' | 'activate') => void;
}

const MODULES = [
  {
    index: '01.',
    title: 'Tableau de bord & Focus autonome',
    summary:
      'Visualisez votre moyenne générale, vos contrôles et devoirs urgents, votre temps d’étude du jour et votre série active. Lancez des sessions 25/5, 50/10 ou personnalisées avec sons d’ambiance intégrés.',
    detail: 'Minuteur autonome sans distraction et enregistrement automatique.',
  },
  {
    index: '02.',
    title: 'Notes de classe & Simulateur de moyenne',
    summary:
      'Saisissez vos notes par matière, barème et coefficient, fixez vos objectifs (/20), suivez vos courbes d’évolution et simulez la note nécessaire au prochain contrôle.',
    detail: 'Calcul pondéré instantané par période et par matière.',
  },
  {
    index: '03.',
    title: 'Devoirs, Examens & Planning',
    summary:
      'Organisez vos devoirs, contrôles et révisions en vue liste groupée par échéance ou en tableau Kanban, avec modèles prêts à l’emploi (DS en 5 jours, semaine d’examens).',
    detail: 'Vue Aujourd’hui · Cette semaine · À venir · Kanban.',
  },
  {
    index: '04.',
    title: 'Fiches de cours & Flashcards SM-2',
    summary:
      'Rédigez des fiches de synthèse claires par matière et étiquettes, puis révisez avec des paquets de flashcards à répétition espacée SM-2 et raccourcis clavier.',
    detail: 'Fiches structurées et planification intelligente des révisions.',
  },
  {
    index: '05.',
    title: 'Statistiques, Classement & Sauvegardes',
    summary:
      'Suivez votre régularité sur 12 mois via la heatmap annuelle, consultez l’historique d’activité et sauvegardez vos données en instantanés cloud, JSON ou CSV.',
    detail: 'Exports portables des notes, devoirs et sessions.',
  },
];

const FAQ_ITEMS = [
  {
    q: 'Toutes les fonctionnalités d’EVO STUDY sont-elles vraiment gratuites ?',
    a: 'Oui. Dès la création et la vérification de votre compte étudiant, vous accédez gratuitement à l’ensemble des outils quotidiens et des 20 modules avancés : Studio de personnalisation, Planning algorithmique & IA Gemini, simulateurs multi-scénarios, révision ciblée SRS, sauvegardes cloud illimitées et bilan scolaire imprimable en PDF.',
  },
  {
    q: 'Comment fonctionne l’assistant IA pour le planning et la génération de flashcards ?',
    a: 'Vous pouvez saisir gratuitement votre propre clé API (Gemini, OpenAI, Claude, Mistral, Groq, OpenRouter ou compatible OpenAI) dans Paramètres > Intelligence Artificielle (stockée uniquement dans votre navigateur), ou utiliser le solveur algorithmique déterministe et la création manuelle de flashcards sans aucune clé.',
  },
  {
    q: 'Comment fonctionne la contribution libre en Dirhams (MAD) ?',
    a: 'Le soutien financier en Dirhams marocains (CMI, virement RIB ou bon de versement) est entièrement facultatif et n’est jamais requis pour débloquer une fonctionnalité. Il sert uniquement à soutenir librement le maintien du projet.',
  },
  {
    q: 'Existe-t-il une connexion démo instantanée sans compte ?',
    a: 'Non. Pour garantir la persistance réelle et privée de vos notes, fiches, devoirs et sessions dans Cloud Firestore, l’accès à EVO STUDY nécessite un compte vérifié ou l’activation d’un code approuvé par l’administration.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({ theme, onToggleTheme, onStartAuth }) => {
  const [legalModalType, setLegalModalType] = useState<'privacy' | 'terms' | 'payment' | null>(null);
  const [isDemoModalOpen, setIsDemoModalOpen] = useState(false);
  const [isContactModalOpen, setIsContactModalOpen] = useState(false);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      {/* 3-Zone Top Bar Contract */}
      <header className="border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-[var(--text)] whitespace-nowrap shrink-0"
          >
            EVO STUDY
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[var(--text-muted)]">
            <a href="#modules" className="hover:text-[var(--text)] transition-colors whitespace-nowrap shrink-0">
              Modules
            </a>
            <a href="#workflow" className="hover:text-[var(--text)] transition-colors whitespace-nowrap shrink-0">
              Fonctionnement
            </a>
            <a href="#acces" className="hover:text-[var(--text)] transition-colors whitespace-nowrap shrink-0">
              Accès
            </a>
            <a href="#faq" className="hover:text-[var(--text)] transition-colors whitespace-nowrap shrink-0">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onStartAuth('login')}
              className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Connexion
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="max-w-6xl mx-auto px-6">
        {/* Hero */}
        <section className="py-16 md:py-20 border-b border-[var(--border)]">
          <div className="flex justify-end mb-6">
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer whitespace-nowrap"
            >
              {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
              {theme === 'dark' ? 'Thème clair' : 'Thème sombre'}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-7 space-y-6">
              <p className="text-xs font-medium text-[var(--text-muted)]">
                Espace de travail étudiant · Notes & Moyennes · Devoirs, Fiches & Focus
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-[var(--text)] leading-[1.12] [text-wrap:balance]">
                Pilotez vos notes, devoirs, examens et révisions dans un espace clair.
              </h1>
              <p className="text-base text-[var(--text-muted)] leading-relaxed max-w-2xl">
                EVO STUDY réunit vos notes de classe et simulateur de moyenne, votre planning de devoirs et contrôles,
                vos fiches de cours avec flashcards SM-2 et un minuteur Focus autonome sans distraction.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onStartAuth('login')}
                  className="px-5 py-2.5 rounded-md text-sm font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Connexion <ArrowRight size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => onStartAuth('signup')}
                  className="px-5 py-2.5 rounded-md text-sm font-medium border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer whitespace-nowrap"
                >
                  Créer un compte gratuit
                </button>
                <button
                  type="button"
                  onClick={() => setIsDemoModalOpen(true)}
                  className="px-4 py-2.5 rounded-md text-sm font-medium text-[var(--accent-ink)] hover:underline transition-colors cursor-pointer whitespace-nowrap"
                >
                  Demander un code d’essai
                </button>
              </div>
            </div>

            {/* Structured Workspace Preview */}
            <div className="lg:col-span-5 bg-[var(--surface)] border border-[var(--border)] rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[var(--border)] flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--text)]">
                  Aperçu de l’espace étudiant
                </span>
                <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
                  Focus · 25:00
                </span>
              </div>
              <div className="p-5 space-y-4">
                <div className="grid grid-cols-3 gap-3 pb-4 border-b border-[var(--border)]">
                  <div>
                    <p className="text-xs text-[var(--text-muted)]">Moyenne</p>
                    <p className="font-mono tabular-nums text-lg font-semibold text-[var(--text)] mt-0.5">
                      15,4 / 20
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[var(--text-muted)]">Étude du jour</p>
                    <p className="font-mono tabular-nums text-lg font-semibold text-[var(--text)] mt-0.5">
                      2h 15m
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[var(--text-muted)]">Cartes dues</p>
                    <p className="font-mono tabular-nums text-lg font-semibold text-[var(--text)] mt-0.5">
                      18
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-medium text-[var(--text-muted)]">
                    Prochaines échéances & notes récentes
                  </p>
                  <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-md">
                    <div className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-medium text-[var(--text)]">
                          Contrôle — Analyse réelle Ch. 4
                        </p>
                        <p className="text-[var(--text-muted)]">Mathématiques · Examen · Coeff. 3</p>
                      </div>
                      <span className="font-mono tabular-nums text-[var(--text-muted)]">J-3</span>
                    </div>
                    <div className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-medium text-[var(--text)]">
                          Fiche synthèse — Structures de graphes
                        </p>
                        <p className="text-[var(--text-muted)]">Algorithmique · Fiche & 14 cartes</p>
                      </div>
                      <span className="font-mono tabular-nums text-[var(--text-muted)]">Prêt</span>
                    </div>
                    <div className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-medium text-[var(--text)]">
                          DS Droit administratif
                        </p>
                        <p className="text-[var(--text-muted)]">Droit public · Note saisie</p>
                      </div>
                      <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                        16 / 20
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Modules Section */}
        <section id="modules" className="py-16 border-b border-[var(--border)] space-y-8">
          <div className="max-w-2xl space-y-2">
            <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--text)]">
              Modules intégrés et persistés en base de données
            </h2>
            <p className="text-sm text-[var(--text-muted)]">
              Chaque module synchronise vos modifications en temps réel avec Cloud Firestore et alimente votre
              historique d’activité.
            </p>
          </div>

          <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-lg bg-[var(--surface)]">
            {MODULES.map((m) => (
              <div key={m.index} className="p-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                <div className="md:col-span-4 flex items-baseline gap-3">
                  <span className="font-mono tabular-nums text-xs font-semibold text-[var(--accent)]">
                    {m.index}
                  </span>
                  <h3 className="font-display text-base font-semibold text-[var(--text)]">
                    {m.title}
                  </h3>
                </div>
                <div className="md:col-span-5">
                  <p className="text-sm text-[var(--text-muted)] leading-relaxed">{m.summary}</p>
                </div>
                <div className="md:col-span-3 md:text-right">
                  <p className="text-xs text-[var(--text-muted)]">{m.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Workflow & Full Free Access Section */}
        <section id="workflow" className="py-16 border-b border-[var(--border)]">
          <div id="acces" className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-3">
              <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--text)]">
                100 % gratuit pour tous les étudiants
              </h2>
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                Créez un compte vérifié et profitez immédiatement de l’ensemble de l’espace de travail et de tous les
                modules avancés sans aucun abonnement ni limitation artificielle.
              </p>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="p-6 rounded-lg border border-[var(--accent-border)] bg-[var(--surface)] flex flex-col justify-between space-y-5">
                <div className="space-y-3">
                  <p className="text-xs font-medium text-[var(--accent-ink)]">Accès Étudiant · 0 MAD</p>
                  <h3 className="font-display text-xl font-bold text-[var(--text)]">
                    Tout est inclus gratuitement
                  </h3>
                  <ul className="space-y-2 text-xs text-[var(--text-muted)]">
                    <li className="flex items-center gap-2">
                      <Check size={14} className="text-[var(--accent)] shrink-0" />
                      Matières, notes, simulateurs multi-scénarios &amp; Kanban
                    </li>
                    <li className="flex items-center gap-2">
                      <Check size={14} className="text-[var(--accent)] shrink-0" />
                      Planning Algo &amp; IA, Studio UI, Focus &amp; Lecteur audio intégré
                    </li>
                    <li className="flex items-center gap-2">
                      <Check size={14} className="text-[var(--accent)] shrink-0" />
                      Cours → Flashcards IA, SM-2, sauvegardes illimitées &amp; Bilan PDF
                    </li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => onStartAuth('signup')}
                  className="w-full py-2.5 px-4 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white transition-colors cursor-pointer"
                >
                  Créer mon compte gratuit
                </button>
              </div>

              <div className="p-6 rounded-lg border border-[var(--border)] bg-[var(--surface)] flex flex-col justify-between space-y-5">
                <div className="space-y-3">
                  <p className="text-xs font-medium text-[var(--text-muted)]">
                    Soutien libre · Maroc (MAD)
                  </p>
                  <h3 className="font-display text-xl font-bold text-[var(--text)]">
                    Contribution facultative
                  </h3>
                  <ul className="space-y-2 text-xs text-[var(--text-muted)]">
                    <li className="flex items-center gap-2">
                      <Check size={14} className="text-[var(--accent)] shrink-0" />
                      Aucune fonctionnalité bloquée sans paiement
                    </li>
                    <li className="flex items-center gap-2">
                      <Check size={14} className="text-[var(--accent)] shrink-0" />
                      Clé API IA personnelle au choix configurable dans Paramètres
                    </li>
                    <li className="flex items-center gap-2">
                      <Check size={14} className="text-[var(--accent)] shrink-0" />
                      Soutien optionnel CMI / RIB / Bon MAD avec reçu officiel
                    </li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => onStartAuth('activate')}
                  className="w-full py-2.5 px-4 rounded-md text-xs font-medium border border-[var(--border)] text-[var(--text)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer"
                >
                  Activer un code reçu par e-mail
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="py-16 space-y-6">
          <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--text)]">
            Questions fréquentes
          </h2>
          <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-lg bg-[var(--surface)]">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    className="w-full px-6 py-4 flex items-center justify-between text-left gap-4 hover:bg-[var(--surface-muted)] transition-colors cursor-pointer"
                  >
                    <span className="text-sm font-semibold text-[var(--text)]">{item.q}</span>
                    {isOpen ? (
                      <ChevronUp size={16} className="text-[var(--text-muted)] shrink-0" />
                    ) : (
                      <ChevronDown size={16} className="text-[var(--text-muted)] shrink-0" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="px-6 pb-5 text-sm text-[var(--text-muted)] leading-relaxed">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border)] bg-[var(--surface)]">
        <div className="max-w-6xl mx-auto px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--text-muted)]">
          <span>© 2026 EVO STUDY · Plateforme d’organisation académique</span>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => setIsContactModalOpen(true)}
              className="hover:text-[var(--text)] transition-colors cursor-pointer"
            >
              Contact
            </button>
            <button
              type="button"
              onClick={() => setLegalModalType('privacy')}
              className="hover:text-[var(--text)] transition-colors cursor-pointer"
            >
              Politique de confidentialité
            </button>
            <button
              type="button"
              onClick={() => setLegalModalType('terms')}
              className="hover:text-[var(--text)] transition-colors cursor-pointer"
            >
              Conditions d’utilisation
            </button>
            <button
              type="button"
              onClick={() => setLegalModalType('payment')}
              className="hover:text-[var(--text)] transition-colors cursor-pointer"
            >
              Paiements (Maroc / MAD)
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
      <ContactModal isOpen={isContactModalOpen} onClose={() => setIsContactModalOpen(false)} />
    </div>
  );
};
