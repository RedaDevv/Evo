import React, { useState } from 'react';
import {
  Palette,
  LayoutGrid,
  Scale,
  Clock,
  ArrowUp,
  ArrowDown,
  Save,
  RotateCcw,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  SlidersHorizontal,
} from 'lucide-react';
import {
  CardRadius,
  DashboardWidgetId,
  ExtendedUiPrefs,
  Profile,
  ProfileCustomization,
  UiDensity,
} from '../types';
import { dbService } from '../services/database';
import {
  ACCENT_PALETTES,
  DEFAULT_CUSTOMIZATION,
  WIDGET_LABELS,
  isPremiumActive,
  mergeCustomization,
} from '../services/planFeatures';
import { DEFAULT_UI_PREFS, useWorkspaceExtensions } from '../services/workspaceExtensions';
import { PremiumBadge, PremiumGateCard } from './PremiumGate';

interface CustomizationViewProps {
  profile: Profile;
  onUpgradeBilling: () => void;
  onRequestDemo: () => void;
  onActivateCode: () => void;
}

const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

export const CustomizationView: React.FC<CustomizationViewProps> = ({
  profile,
  onUpgradeBilling,
  onRequestDemo,
  onActivateCode,
}) => {
  const hasPremium = isPremiumActive(profile);
  const { ext, updateExt } = useWorkspaceExtensions(profile.userId);
  const [draft, setDraft] = useState<ProfileCustomization>(() =>
    mergeCustomization(profile.customization)
  );
  const [newPresetName, setNewPresetName] = useState('');
  const [newWindowLabel, setNewWindowLabel] = useState('');
  const [newWindowStart, setNewWindowStart] = useState(18);
  const [newWindowEnd, setNewWindowEnd] = useState(19);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const updateUiPref = <K extends keyof ExtendedUiPrefs>(key: K, value: ExtendedUiPrefs[K]) => {
    updateExt((prev) => ({
      ...prev,
      uiPrefs: {
        ...prev.uiPrefs,
        [key]: value,
      },
    }));
  };

  const handleSave = async () => {
    setIsSaving(true);
    setFeedback(null);
    try {
      await dbService.updateCustomization(profile.userId, draft);
      setFeedback({ type: 'ok', text: 'Personnalisation enregistrée et appliquée à votre espace.' });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Erreur lors de la sauvegarde.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    setDraft(DEFAULT_CUSTOMIZATION);
    updateExt((prev) => ({
      ...prev,
      uiPrefs: { ...DEFAULT_UI_PREFS },
    }));
    setFeedback({ type: 'ok', text: 'Réglages par défaut chargés (pensez à enregistrer).' });
  };

  const toggleWidget = (id: DashboardWidgetId) => {
    setDraft((prev) => {
      const exists = prev.visibleWidgets.includes(id);
      const next = exists
        ? prev.visibleWidgets.filter((w) => w !== id)
        : [...prev.visibleWidgets, id];
      return {
        ...prev,
        visibleWidgets: next.length > 0 ? next : [id],
      };
    });
  };

  const moveWidget = (id: DashboardWidgetId, dir: -1 | 1) => {
    setDraft((prev) => {
      const idx = prev.widgetOrder.indexOf(id);
      if (idx < 0) return prev;
      const target = idx + dir;
      if (target < 0 || target >= prev.widgetOrder.length) return prev;
      const order = [...prev.widgetOrder];
      [order[idx], order[target]] = [order[target], order[idx]];
      return { ...prev, widgetOrder: order };
    });
  };

  const applySavedLayout = (presetId: string) => {
    const found = draft.savedLayouts.find((l) => l.id === presetId);
    if (!found) return;
    setDraft((prev) => ({
      ...prev,
      activeLayoutName: found.name,
      visibleWidgets: [...found.visibleWidgets],
      widgetOrder: [...found.widgetOrder],
    }));
  };

  const saveCurrentAsLayout = () => {
    const clean = newPresetName.trim().slice(0, 40);
    if (!clean) return;
    const id = `custom-${Date.now()}`;
    setDraft((prev) => ({
      ...prev,
      activeLayoutName: clean,
      savedLayouts: [
        ...prev.savedLayouts.slice(0, 5),
        {
          id,
          name: clean,
          visibleWidgets: [...prev.visibleWidgets],
          widgetOrder: [...prev.widgetOrder],
        },
      ],
    }));
    setNewPresetName('');
  };

  const addBlockedWindow = () => {
    if (!newWindowLabel.trim() || newWindowEnd <= newWindowStart) return;
    setDraft((prev) => ({
      ...prev,
      blockedWindows: [
        ...prev.blockedWindows.slice(0, 9),
        {
          id: `bw-${Date.now()}`,
          label: newWindowLabel.trim().slice(0, 60),
          startHour: Math.max(0, Math.min(23, Number(newWindowStart))),
          endHour: Math.max(1, Math.min(24, Number(newWindowEnd))),
        },
      ],
    }));
    setNewWindowLabel('');
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-base font-bold text-[var(--text)]">
              Studio de Personnalisation
            </h2>
            <PremiumBadge label="Actif" />
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Ajustez la palette, la disposition du tableau de bord, les règles de notation et vos créneaux Focus.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="px-3.5 py-2 rounded-md text-xs font-medium border border-[var(--border)] text-[var(--text)] hover:bg-[var(--surface-muted)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw size={13} /> Défaut
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Save size={14} /> {isSaving ? 'Enregistrement…' : 'Enregistrer les réglages'}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-md border text-xs flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200'
          }`}
        >
          {feedback.type === 'ok' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* #1 Accent Palette & UI Density */}
      <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-5">
        <div className="flex items-center gap-2 border-b border-[var(--border)] pb-3">
          <Palette size={16} className="text-[var(--accent)]" />
          <h3 className="font-display text-sm font-semibold text-[var(--text)]">
            1. Palette d’accentuation sobre, densité & arrondis
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {ACCENT_PALETTES.map((pal) => {
            const active = draft.accentPalette === pal.id;
            return (
              <button
                key={pal.id}
                type="button"
                onClick={() => setDraft((p) => ({ ...p, accentPalette: pal.id }))}
                className={`p-3 rounded-md border text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border)] hover:bg-[var(--surface-muted)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="w-5 h-5 rounded border border-[var(--border)]" style={{ backgroundColor: pal.primaryHex }} />
                  {active && <span className="text-[10px] font-mono text-[var(--accent-ink)]">ACTIF</span>}
                </div>
                <p className="text-xs font-semibold text-[var(--text)]">{pal.label}</p>
                <p className="text-[11px] text-[var(--text-muted)] mt-0.5">{pal.description}</p>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[var(--border)]">
          <div>
            <label className="block text-xs font-medium text-[var(--text)] mb-2">
              Densité d’affichage
            </label>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: 'compact', label: 'Compacte' },
                { id: 'standard', label: 'Standard' },
                { id: 'relaxed', label: 'Aérée' },
              ] as Array<{ id: UiDensity; label: string }>).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDraft((p) => ({ ...p, density: d.id }))}
                  className={`py-2 px-3 rounded-md border text-xs font-medium cursor-pointer ${
                    draft.density === d.id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                      : 'border-[var(--border)] text-[var(--text-muted)]'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text)] mb-2">
              Style des bordures & cartes
            </label>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: 'sharp', label: 'Net (4px)' },
                { id: 'standard', label: 'Éditorial (8px)' },
                { id: 'soft', label: 'Doux (12px)' },
              ] as Array<{ id: CardRadius; label: string }>).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setDraft((p) => ({ ...p, cardRadius: r.id }))}
                  className={`py-2 px-3 rounded-md border text-xs font-medium cursor-pointer ${
                    draft.cardRadius === r.id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                      : 'border-[var(--border)] text-[var(--text-muted)]'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* #2 Modular Dashboard & Saved Layout Profiles */}
      <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
          <div className="flex items-center gap-2">
            <LayoutGrid size={16} className="text-[var(--accent)]" />
            <h3 className="font-display text-sm font-semibold text-[var(--text)]">
              2. Tableau de bord modulaire & profils enregistrés
            </h3>
          </div>
          <span className="text-xs font-mono text-[var(--text-muted)]">
            Profil actif : {draft.activeLayoutName}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {draft.savedLayouts.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applySavedLayout(preset.id)}
              className={`px-3 py-1.5 rounded-md border text-xs font-medium cursor-pointer ${
                draft.activeLayoutName === preset.name
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                  : 'border-[var(--border)] text-[var(--text)] hover:bg-[var(--surface-muted)]'
              }`}
            >
              {preset.name}
            </button>
          ))}
          <div className="flex items-center gap-1.5 ml-auto">
            <input
              type="text"
              value={newPresetName}
              onChange={(e) => setNewPresetName(e.target.value)}
              placeholder="Nouveau profil (ex: Concours)…"
              className="px-2.5 py-1.5 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
            />
            <button
              type="button"
              onClick={saveCurrentAsLayout}
              className="px-3 py-1.5 rounded-md border border-[var(--border)] text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-muted)] cursor-pointer"
            >
              Créer profil
            </button>
          </div>
        </div>

        <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-md">
          {draft.widgetOrder.map((wId, index) => {
            const visible = draft.visibleWidgets.includes(wId);
            return (
              <div key={wId} className="px-4 py-2.5 flex items-center justify-between gap-3">
                <label className="flex items-center gap-2.5 text-xs font-medium text-[var(--text)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={visible}
                    onChange={() => toggleWidget(wId)}
                    className="rounded border-[var(--border)] accent-[var(--accent)]"
                  />
                  <span>{WIDGET_LABELS[wId]}</span>
                </label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => moveWidget(wId, -1)}
                    className="p-1 rounded border border-[var(--border)] text-[var(--text)] disabled:opacity-30 cursor-pointer"
                    aria-label="Monter"
                  >
                    <ArrowUp size={13} />
                  </button>
                  <button
                    type="button"
                    disabled={index === draft.widgetOrder.length - 1}
                    onClick={() => moveWidget(wId, 1)}
                    className="p-1 rounded border border-[var(--border)] text-[var(--text)] disabled:opacity-30 cursor-pointer"
                    aria-label="Descendre"
                  >
                    <ArrowDown size={13} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* #3 Grading Rules */}
      <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
          <div className="flex items-center gap-2">
            <Scale size={16} className="text-[var(--accent)]" />
            <h3 className="font-display text-sm font-semibold text-[var(--text)]">
              3. Règles académiques & pondération par type d’épreuve
            </h3>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text)] cursor-pointer">
            <input
              type="checkbox"
              checked={draft.gradingRules.enabled}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  gradingRules: { ...p.gradingRules, enabled: e.target.checked },
                }))
              }
              className="accent-[var(--accent)]"
            />
            Activer la pondération par type
          </label>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {(['DS', 'DM', 'TP', 'INTERRO', 'EXAM'] as const).map((typeKey) => (
            <div key={typeKey}>
              <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                Poids {typeKey}
              </label>
              <input
                type="number"
                step="0.5"
                min={0.5}
                max={10}
                value={draft.gradingRules.typeWeights[typeKey]}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    gradingRules: {
                      ...p.gradingRules,
                      typeWeights: {
                        ...p.gradingRules.typeWeights,
                        [typeKey]: Math.max(0.5, Math.min(10, Number(e.target.value) || 1)),
                      },
                    },
                  }))
                }
                className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono tabular-nums text-xs text-[var(--text)]"
              />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Seuil de validation (/20)
            </label>
            <input
              type="number"
              step="0.5"
              min={5}
              max={18}
              value={draft.gradingRules.minPassingScore}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  gradingRules: {
                    ...p.gradingRules,
                    minPassingScore: Math.max(5, Math.min(18, Number(e.target.value) || 10)),
                  },
                }))
              }
              className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono tabular-nums text-xs text-[var(--text)]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Note éliminatoire / alerte critique (/20)
            </label>
            <input
              type="number"
              step="0.5"
              min={0}
              max={12}
              value={draft.gradingRules.eliminatoryScore}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  gradingRules: {
                    ...p.gradingRules,
                    eliminatoryScore: Math.max(0, Math.min(12, Number(e.target.value) || 6)),
                  },
                }))
              }
              className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono tabular-nums text-xs text-[var(--text)]"
            />
          </div>
        </div>
      </section>

      {/* #4 Custom Focus Presets, Weekday Targets & Blocked Windows */}
      <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-5">
        <div className="flex items-center gap-2 border-b border-[var(--border)] pb-3">
          <Clock size={16} className="text-[var(--accent)]" />
          <h3 className="font-display text-sm font-semibold text-[var(--text)]">
            4. Profils Focus personnalisés, charge quotidienne & plages bloquées
          </h3>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-[var(--text)]">
            Minuteurs Focus favoris (travail / pause en minutes)
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {draft.focusPresets.map((fp, idx) => (
              <div key={fp.id} className="p-3 rounded-md border border-[var(--border)] space-y-2">
                <input
                  type="text"
                  value={fp.label}
                  onChange={(e) =>
                    setDraft((p) => {
                      const next = [...p.focusPresets];
                      next[idx] = { ...next[idx], label: e.target.value.slice(0, 30) };
                      return { ...p, focusPresets: next };
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded border border-[var(--border)] bg-[var(--bg)] text-xs font-semibold text-[var(--text)]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-[11px] text-[var(--text-muted)]">
                    Travail (min)
                    <input
                      type="number"
                      min={10}
                      max={180}
                      value={fp.workMinutes}
                      onChange={(e) =>
                        setDraft((p) => {
                          const next = [...p.focusPresets];
                          next[idx] = {
                            ...next[idx],
                            workMinutes: Math.max(10, Math.min(180, Number(e.target.value) || 25)),
                          };
                          return { ...p, focusPresets: next };
                        })
                      }
                      className="mt-1 w-full px-2 py-1 rounded border border-[var(--border)] bg-[var(--bg)] font-mono tabular-nums text-xs text-[var(--text)]"
                    />
                  </label>
                  <label className="text-[11px] text-[var(--text-muted)]">
                    Pause (min)
                    <input
                      type="number"
                      min={2}
                      max={45}
                      value={fp.breakMinutes}
                      onChange={(e) =>
                        setDraft((p) => {
                          const next = [...p.focusPresets];
                          next[idx] = {
                            ...next[idx],
                            breakMinutes: Math.max(2, Math.min(45, Number(e.target.value) || 5)),
                          };
                          return { ...p, focusPresets: next };
                        })
                      }
                      className="mt-1 w-full px-2 py-1 rounded border border-[var(--border)] bg-[var(--bg)] font-mono tabular-nums text-xs text-[var(--text)]"
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-[var(--border)]">
          <p className="text-xs font-medium text-[var(--text)]">
            Objectif d’heures d’étude par jour de la semaine (utilisé par le Planning Algo & IA)
          </p>
          <div className="grid grid-cols-7 gap-2">
            {WEEKDAYS.map((dayLabel, idx) => (
              <div key={dayLabel}>
                <label className="block text-[11px] text-center text-[var(--text-muted)] mb-1">{dayLabel}</label>
                <input
                  type="number"
                  step="0.5"
                  min={0.5}
                  max={14}
                  value={draft.dailyTargetsByWeekday[idx] ?? 2.5}
                  onChange={(e) =>
                    setDraft((p) => {
                      const next = [...p.dailyTargetsByWeekday];
                      next[idx] = Math.max(0.5, Math.min(14, Number(e.target.value) || 1));
                      return { ...p, dailyTargetsByWeekday: next };
                    })
                  }
                  className="w-full px-2 py-1.5 rounded border border-[var(--border)] bg-[var(--bg)] font-mono tabular-nums text-xs text-center text-[var(--text)]"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-[var(--border)]">
          <p className="text-xs font-medium text-[var(--text)]">
            Plages horaires indisponibles (cours en présentiel, repas, repos)
          </p>
          <div className="flex flex-wrap gap-2">
            {draft.blockedWindows.map((w) => (
              <span
                key={w.id}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-muted)] text-xs"
              >
                <span className="font-medium text-[var(--text)]">{w.label}</span>
                <span className="font-mono tabular-nums text-[var(--text-muted)]">
                  {w.startHour}h–{w.endHour}h
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((p) => ({
                      ...p,
                      blockedWindows: p.blockedWindows.filter((item) => item.id !== w.id),
                    }))
                  }
                  className="text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                  aria-label="Supprimer plage"
                >
                  <Trash2 size={12} />
                </button>
              </span>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <input
              type="text"
              value={newWindowLabel}
              onChange={(e) => setNewWindowLabel(e.target.value)}
              placeholder="Ex: Sport / Cours amphi"
              className="px-2.5 py-1.5 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
            />
            <input
              type="number"
              min={0}
              max={23}
              value={newWindowStart}
              onChange={(e) => setNewWindowStart(Number(e.target.value))}
              className="w-16 px-2 py-1.5 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono text-xs text-[var(--text)]"
            />
            <span className="text-xs text-[var(--text-muted)]">à</span>
            <input
              type="number"
              min={1}
              max={24}
              value={newWindowEnd}
              onChange={(e) => setNewWindowEnd(Number(e.target.value))}
              className="w-16 px-2 py-1.5 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono text-xs text-[var(--text)]"
            />
            <button
              type="button"
              onClick={addBlockedWindow}
              className="px-3 py-1.5 rounded-md border border-[var(--border)] text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-muted)] inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus size={13} /> Ajouter plage
            </button>
          </div>
        </div>
      </section>

      {/* #5 Ergonomie, Taille du texte & Rythme */}
      <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
          <div className="flex items-center gap-2">
            <SlidersHorizontal size={16} className="text-[var(--accent)]" />
            <h3 className="font-display text-sm font-semibold text-[var(--text)]">
              5. Ergonomie, Taille du texte &amp; Rythme (appliqué en direct)
            </h3>
          </div>
          <span className="text-[11px] text-[var(--text-muted)]">
            Sauvegarde locale instantanée
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[var(--text)] mb-2">
              Taille du texte
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {([
                { id: 'sm', label: 'Compacte' },
                { id: 'md', label: 'Standard' },
                { id: 'lg', label: 'Confort' },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateUiPref('textScale', opt.id)}
                  className={`py-2 px-2 rounded-md border text-xs font-medium cursor-pointer ${
                    ext.uiPrefs.textScale === opt.id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                      : 'border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text)] mb-2">
              Premier jour de la semaine
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {([
                { id: 'monday', label: 'Lundi' },
                { id: 'sunday', label: 'Dimanche' },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateUiPref('weekStartsOn', opt.id)}
                  className={`py-2 px-3 rounded-md border text-xs font-medium cursor-pointer ${
                    ext.uiPrefs.weekStartsOn === opt.id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                      : 'border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text)] mb-2">
              Format horaire
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {([
                { id: '24h', label: '24h (14:30)' },
                { id: '12h', label: '12h (2:30 PM)' },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateUiPref('timeFormat', opt.id)}
                  className={`py-2 px-3 rounded-md border text-xs font-medium cursor-pointer ${
                    ext.uiPrefs.timeFormat === opt.id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                      : 'border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-[var(--border)]">
          <label className="flex items-start gap-2.5 text-xs text-[var(--text)] cursor-pointer">
            <input
              type="checkbox"
              checked={ext.uiPrefs.essentialMode}
              onChange={(e) => updateUiPref('essentialMode', e.target.checked)}
              className="mt-0.5 accent-[var(--accent)]"
            />
            <span>
              <span className="font-medium block">Mode essentiel</span>
              <span className="text-[11px] text-[var(--text-muted)]">
                Allège le tableau de bord en masquant les widgets secondaires
              </span>
            </span>
          </label>

          <label className="flex items-start gap-2.5 text-xs text-[var(--text)] cursor-pointer">
            <input
              type="checkbox"
              checked={ext.uiPrefs.hideEmptySections}
              onChange={(e) => updateUiPref('hideEmptySections', e.target.checked)}
              className="mt-0.5 accent-[var(--accent)]"
            />
            <span>
              <span className="font-medium block">Masquer les sections vides</span>
              <span className="text-[11px] text-[var(--text-muted)]">
                Cache automatiquement les blocs sans données actives
              </span>
            </span>
          </label>

          <label className="flex items-start gap-2.5 text-xs text-[var(--text)] cursor-pointer">
            <input
              type="checkbox"
              checked={ext.uiPrefs.focusSoundChime}
              onChange={(e) => updateUiPref('focusSoundChime', e.target.checked)}
              className="mt-0.5 accent-[var(--accent)]"
            />
            <span>
              <span className="font-medium block">Cloche de fin de cycle</span>
              <span className="text-[11px] text-[var(--text-muted)]">
                Sonnerie douce à la fin d’une session Focus
              </span>
            </span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-[var(--border)]">
          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Pause longue après 4 cycles (min)
            </label>
            <input
              type="number"
              min={10}
              max={45}
              value={ext.uiPrefs.longBreakMinutes}
              onChange={(e) =>
                updateUiPref('longBreakMinutes', Math.max(10, Math.min(45, Number(e.target.value) || 15)))
              }
              className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono tabular-nums text-xs text-[var(--text)]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Rappel hydratation / repos (min)
            </label>
            <input
              type="number"
              min={20}
              max={120}
              value={ext.uiPrefs.hydrationBreakMinutes}
              onChange={(e) =>
                updateUiPref('hydrationBreakMinutes', Math.max(20, Math.min(120, Number(e.target.value) || 50)))
              }
              className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono tabular-nums text-xs text-[var(--text)]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Heure de coupure du soir (h)
            </label>
            <input
              type="number"
              min={18}
              max={23}
              value={ext.uiPrefs.eveningCutoffHour}
              onChange={(e) =>
                updateUiPref('eveningCutoffHour', Math.max(18, Math.min(23, Number(e.target.value) || 22)))
              }
              className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono tabular-nums text-xs text-[var(--text)]"
            />
          </div>
        </div>
      </section>
    </div>
  );
};
