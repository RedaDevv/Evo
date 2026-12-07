import {
  AccentPalette,
  DashboardWidgetId,
  Profile,
  ProfileCustomization,
} from '../types';

export const ACCENT_PALETTES: Array<{
  id: AccentPalette;
  label: string;
  description: string;
  primaryHex: string;
  softHex: string;
}> = [
  {
    id: 'claude',
    label: 'Claude Terracotta',
    description: 'Thème éditorial par défaut : papier chaud et terre cuite.',
    primaryHex: '#C96442',
    softHex: '#F4E6E0',
  },
  {
    id: 'slate',
    label: 'Encre Graphite',
    description: 'Palette monochrome sobre, neutre et contrastée.',
    primaryHex: '#3E3C37',
    softHex: '#ECEAE2',
  },
  {
    id: 'forest',
    label: 'Vert Forêt',
    description: 'Contraste apaisant idéal pour les longues sessions.',
    primaryHex: '#0F766E',
    softHex: '#F0FDFA',
  },
  {
    id: 'burgundy',
    label: 'Bordeaux Sobre',
    description: 'Tonalité académique classique et structurée.',
    primaryHex: '#881337',
    softHex: '#FFF1F2',
  },
  {
    id: 'navy',
    label: 'Bleu Nuit',
    description: 'Bleu universitaire sobre à forte lisibilité.',
    primaryHex: '#1E3A8A',
    softHex: '#EFF6FF',
  },
  {
    id: 'sand',
    label: 'Ocre & Graphite',
    description: 'Accent chaud discret sur base neutre.',
    primaryHex: '#92400E',
    softHex: '#FFFBEB',
  },
];

export const WIDGET_LABELS: Record<DashboardWidgetId, string> = {
  kpis: 'Indicateurs clés (Moyenne, Devoirs, Focus, Série)',
  focusTimer: 'Minuteur Focus & Sons d’ambiance',
  upcomingTasks: 'Échéances et devoirs prioritaires',
  recentNotes: 'Fiches de cours récentes',
  weakSubjects: 'Matières à consolider',
  quickCalc: 'Calculateur de moyenne rapide',
};

export const DEFAULT_CUSTOMIZATION: ProfileCustomization = {
  accentPalette: 'claude',
  density: 'standard',
  cardRadius: 'standard',
  visibleWidgets: ['kpis', 'focusTimer', 'upcomingTasks', 'recentNotes', 'weakSubjects'],
  widgetOrder: ['kpis', 'focusTimer', 'upcomingTasks', 'recentNotes', 'weakSubjects', 'quickCalc'],
  activeLayoutName: 'Standard',
  savedLayouts: [
    {
      id: 'standard',
      name: 'Standard',
      visibleWidgets: ['kpis', 'focusTimer', 'upcomingTasks', 'recentNotes', 'weakSubjects'],
      widgetOrder: ['kpis', 'focusTimer', 'upcomingTasks', 'recentNotes', 'weakSubjects', 'quickCalc'],
    },
    {
      id: 'ds_week',
      name: 'Semaine de DS',
      visibleWidgets: ['focusTimer', 'upcomingTasks', 'weakSubjects', 'kpis'],
      widgetOrder: ['focusTimer', 'upcomingTasks', 'weakSubjects', 'kpis', 'recentNotes', 'quickCalc'],
    },
    {
      id: 'calm_revision',
      name: 'Révision calme',
      visibleWidgets: ['focusTimer', 'recentNotes', 'kpis'],
      widgetOrder: ['focusTimer', 'recentNotes', 'kpis', 'upcomingTasks', 'weakSubjects', 'quickCalc'],
    },
  ],
  focusPresets: [
    { id: 'pomodoro', label: 'Classique 25/5', workMinutes: 25, breakMinutes: 5 },
    { id: 'deep_50', label: 'Approfondi 50/10', workMinutes: 50, breakMinutes: 10 },
    { id: 'exam_90', label: 'Annales 90/15', workMinutes: 90, breakMinutes: 15 },
  ],
  dailyTargetsByWeekday: [2.5, 2.5, 2.5, 2.5, 2.5, 4, 2.5],
  blockedWindows: [
    { id: 'lunch', label: 'Pause déjeuner', startHour: 12, endHour: 14 },
    { id: 'night', label: 'Repos nocturne', startHour: 22, endHour: 24 },
  ],
  gradingRules: {
    enabled: false,
    minPassingScore: 10,
    eliminatoryScore: 6,
    typeWeights: {
      DS: 2,
      DM: 1,
      TP: 1,
      INTERRO: 1,
      EXAM: 3,
    },
  },
};

export function mergeCustomization(raw: ProfileCustomization | null | undefined): ProfileCustomization {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_CUSTOMIZATION;
  }
  const allWidgets: DashboardWidgetId[] = [
    'kpis',
    'focusTimer',
    'upcomingTasks',
    'recentNotes',
    'weakSubjects',
    'quickCalc',
  ];
  const validOrder = Array.isArray(raw.widgetOrder)
    ? (raw.widgetOrder.filter((w) => allWidgets.includes(w)) as DashboardWidgetId[])
    : [];
  allWidgets.forEach((w) => {
    if (!validOrder.includes(w)) validOrder.push(w);
  });

  return {
    accentPalette:
      raw.accentPalette && raw.accentPalette !== 'slate'
        ? raw.accentPalette
        : DEFAULT_CUSTOMIZATION.accentPalette,
    density: raw.density || DEFAULT_CUSTOMIZATION.density,
    cardRadius: raw.cardRadius || DEFAULT_CUSTOMIZATION.cardRadius,
    visibleWidgets:
      Array.isArray(raw.visibleWidgets) && raw.visibleWidgets.length > 0
        ? (raw.visibleWidgets.filter((w) => allWidgets.includes(w)) as DashboardWidgetId[])
        : DEFAULT_CUSTOMIZATION.visibleWidgets,
    widgetOrder: validOrder,
    activeLayoutName: raw.activeLayoutName || DEFAULT_CUSTOMIZATION.activeLayoutName,
    savedLayouts:
      Array.isArray(raw.savedLayouts) && raw.savedLayouts.length > 0
        ? raw.savedLayouts
        : DEFAULT_CUSTOMIZATION.savedLayouts,
    focusPresets:
      Array.isArray(raw.focusPresets) && raw.focusPresets.length > 0
        ? raw.focusPresets
        : DEFAULT_CUSTOMIZATION.focusPresets,
    dailyTargetsByWeekday:
      Array.isArray(raw.dailyTargetsByWeekday) && raw.dailyTargetsByWeekday.length === 7
        ? raw.dailyTargetsByWeekday.map((n) => Math.max(0.5, Math.min(14, Number(n) || 2)))
        : DEFAULT_CUSTOMIZATION.dailyTargetsByWeekday,
    blockedWindows: Array.isArray(raw.blockedWindows)
      ? raw.blockedWindows
      : DEFAULT_CUSTOMIZATION.blockedWindows,
    gradingRules: raw.gradingRules
      ? {
          enabled: Boolean(raw.gradingRules.enabled),
          minPassingScore: Number(raw.gradingRules.minPassingScore ?? 10),
          eliminatoryScore: Number(raw.gradingRules.eliminatoryScore ?? 6),
          typeWeights: {
            DS: Number(raw.gradingRules.typeWeights?.DS ?? 2),
            DM: Number(raw.gradingRules.typeWeights?.DM ?? 1),
            TP: Number(raw.gradingRules.typeWeights?.TP ?? 1),
            INTERRO: Number(raw.gradingRules.typeWeights?.INTERRO ?? 1),
            EXAM: Number(raw.gradingRules.typeWeights?.EXAM ?? 3),
          },
        }
      : DEFAULT_CUSTOMIZATION.gradingRules,
  };
}

export function isPremiumActive(profile: Profile | null | undefined): boolean {
  return Boolean(profile);
}

export function getPlanLabel(profile: Profile | null | undefined): string {
  if (!profile) return 'Accès complet (Gratuit)';
  if (profile.role === 'ADMIN') return 'Administrateur (Accès complet)';
  if (profile.plan === 'PREMIUM') return 'Accès complet · Soutien actif';
  if (profile.plan === 'PREMIUM_DEMO') return 'Accès complet (Gratuit)';
  return 'Accès complet (100% Gratuit)';
}

export const PREMIUM_FEATURES_CATALOG: Array<{
  id: number;
  category: string;
  title: string;
  description: string;
}> = [
  { id: 1, category: 'Personnalisation', title: 'Studio de thème & densité UI', description: '6 palettes sobres, densité compacte/aérée et arrondis.' },
  { id: 2, category: 'Personnalisation', title: 'Tableau de bord modulaire & profils', description: 'Widgets réordonnables et profils Standard, Semaine de DS, Révision calme.' },
  { id: 3, category: 'Personnalisation', title: 'Règles académiques personnalisées', description: 'Pondération par type (DS/DM/TP/EXAM) et seuils d’alerte.' },
  { id: 4, category: 'Personnalisation', title: 'Profils Focus & disponibilité hebdo', description: 'Minuteurs personnalisés, objectifs par jour et plages bloquées.' },
  { id: 5, category: 'Planning', title: 'Solveur algorithmique de planning', description: 'Répartition déterministe selon urgence, coefficients et retards.' },
  { id: 6, category: 'Planning', title: 'Générateur de calendrier IA (multi-clés)', description: 'Création intelligente d’emploi du temps avec explication.' },
  { id: 7, category: 'Planning', title: 'Comparateur & fusion Algo vs IA', description: 'Comparez les deux propositions et appliquez en un clic.' },
  { id: 8, category: 'Planning', title: 'Mode rattrapage automatique', description: 'Replanification immédiate en cas de séance manquée ou d’examen déplacé.' },
  { id: 9, category: 'Notes & Analytics', title: 'Simulateur Multi-Scénarios & Mention', description: 'Testez 3 scénarios d’examens et visualisez la mention visée.' },
  { id: 10, category: 'Notes & Analytics', title: 'Analyse points faibles & prévision', description: 'Détection des matières critiques et tendance de moyenne.' },
  { id: 11, category: 'Notes & Analytics', title: 'Note requise au prochain contrôle', description: 'Calcul exact de la note nécessaire pour atteindre votre cible.' },
  { id: 12, category: 'Fiches & Révision', title: 'Cours → Flashcards & Synthèse IA', description: 'Transformez un cours ou une fiche en points clés et jeu de cartes éditables.' },
  { id: 13, category: 'Fiches & Révision', title: 'Révision ciblée points faibles (SRS)', description: 'Session focalisée sur les cartes difficiles et taux de rétention.' },
  { id: 14, category: 'Focus & Objectifs', title: 'Objectifs hebdo par matière & alertes', description: 'Suivi précis des heures réalisées par matière.' },
  { id: 15, category: 'Focus & Objectifs', title: 'Journal de séance avec chapitre', description: 'Tracez le chapitre étudié sur chaque session Focus.' },
  { id: 16, category: 'Analytique', title: 'Corrélation Temps passé vs Notes', description: 'Graphique croisé volume horaire / résultats par matière.' },
  { id: 17, category: 'Analytique', title: 'Heatmap multi-filtres & records', description: 'Filtre par activité sur 3, 6 ou 12 mois.' },
  { id: 18, category: 'Sauvegarde', title: 'Sauvegardes cloud illimitées', description: 'Instantanés cloud illimités à tout moment, sans restriction.' },
  { id: 19, category: 'Export', title: 'Bilan scolaire imprimable / PDF', description: 'Relevé académique complet prêt à imprimer.' },
  { id: 20, category: 'Productivité', title: 'Raccourcis clavier & palette étendue', description: 'Accès direct Ctrl/Cmd+K vers Planning, Rattrapage et Bilan.' },
];

export const FREE_ESSENTIALS_LIST = [
  'Gestion illimitée des matières et coefficients',
  'Carnet de notes et calcul automatique des moyennes',
  'Calculateur de moyenne rapide (sans enregistrer)',
  'Devoirs, examens et tableau Kanban / Liste',
  'Fiches de cours structurées avec étiquettes',
  'Flashcards et algorithme de révision espacée SM-2 standard',
  'Minuteur Focus Pomodoro & sons d’ambiance intégrés',
  'Statistiques détaillées, classement et journal d’activité',
  'Sauvegardes cloud illimitées + exports CSV/JSON/PDF',
];
