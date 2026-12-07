import React, { useEffect, useMemo, useState } from 'react';
import {
  Calculator,
  Languages,
  Award,
  HeartHandshake,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  Check,
  Download,
  Play,
  Pause,
  RotateCcw,
  Layers,
  BookOpen,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  ExamPrepItem,
  FormulaItem,
  Profile,
  ReadingEntry,
  Subject,
  VocabEntry,
} from '../types';
import { dbService } from '../services/database';
import { useWorkspaceExtensions } from '../services/workspaceExtensions';

interface StudyToolsViewProps {
  profile: Profile;
  subjects: Subject[];
}

type ToolsTab = 'sciences' | 'languages' | 'exams' | 'routine';

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function daysUntil(dateStr: string): number {
  if (!dateStr) return 0;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${dateStr}T00:00:00`);
  return Math.round((target.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
}

export const StudyToolsView: React.FC<StudyToolsViewProps> = ({ profile, subjects }) => {
  const { ext, updateExt } = useWorkspaceExtensions(profile.userId);
  const [tab, setTab] = useState<ToolsTab>('sciences');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const notify = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback(null), 4500);
  };

  // ---------------- TAB 1: SCIENCES & FORMULES ----------------
  const [fSubject, setFSubject] = useState(subjects[0]?.name || 'Mathématiques');
  const [fChapter, setFChapter] = useState('');
  const [fTitle, setFTitle] = useState('');
  const [fExpr, setFExpr] = useState('');
  const [fNote, setFNote] = useState('');
  const [formulaSearch, setFormulaSearch] = useState('');
  const [hideFormulaAnswers, setHideFormulaAnswers] = useState(false);
  const [revealedFormulaIds, setRevealedFormulaIds] = useState<Record<string, boolean>>({});

  // Quick calculators
  const [r3A, setR3A] = useState('10');
  const [r3B, setR3B] = useState('25');
  const [r3C, setR3C] = useState('16');
  const [pctInit, setPctInit] = useState('12');
  const [pctFinal, setPctFinal] = useState('15');
  const [unitCat, setUnitCat] = useState<'length' | 'time' | 'temp' | 'angle'>('length');
  const [unitVal, setUnitVal] = useState('1');
  const [unitDir, setUnitDir] = useState<'fwd' | 'rev'>('fwd');

  // Exercise timer & common errors
  const [exRunning, setExRunning] = useState(false);
  const [exSeconds, setExSeconds] = useState(0);
  const [errSubject, setErrSubject] = useState(subjects[0]?.name || 'Général');
  const [errText, setErrText] = useState('');

  useEffect(() => {
    if (!exRunning) return;
    const id = window.setInterval(() => setExSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [exRunning]);

  const ruleOfThreeResult = useMemo(() => {
    const a = Number(r3A);
    const b = Number(r3B);
    const c = Number(r3C);
    if (!a || Number.isNaN(a) || Number.isNaN(b) || Number.isNaN(c)) return null;
    return (b * c) / a;
  }, [r3A, r3B, r3C]);

  const pctChangeResult = useMemo(() => {
    const v1 = Number(pctInit);
    const v2 = Number(pctFinal);
    if (!v1 || Number.isNaN(v1) || Number.isNaN(v2)) return null;
    return ((v2 - v1) / v1) * 100;
  }, [pctInit, pctFinal]);

  const unitConverted = useMemo(() => {
    const v = Number(unitVal);
    if (Number.isNaN(v)) return '—';
    if (unitCat === 'length') {
      return unitDir === 'fwd' ? `${(v * 1000).toFixed(2)} m` : `${(v / 1000).toFixed(4)} km`;
    }
    if (unitCat === 'time') {
      return unitDir === 'fwd' ? `${(v * 60).toFixed(1)} min` : `${(v / 60).toFixed(2)} h`;
    }
    if (unitCat === 'temp') {
      return unitDir === 'fwd' ? `${(v + 273.15).toFixed(2)} K` : `${(v - 273.15).toFixed(2)} °C`;
    }
    return unitDir === 'fwd'
      ? `${((v * Math.PI) / 180).toFixed(4)} rad`
      : `${((v * 180) / Math.PI).toFixed(2)} °`;
  }, [unitCat, unitVal, unitDir]);

  const filteredFormulas = useMemo(() => {
    const q = formulaSearch.trim().toLowerCase();
    return ext.formulas.filter((f) => {
      if (!q) return true;
      return (
        f.title.toLowerCase().includes(q) ||
        f.subjectName.toLowerCase().includes(q) ||
        f.chapter.toLowerCase().includes(q) ||
        f.expression.toLowerCase().includes(q)
      );
    });
  }, [ext.formulas, formulaSearch]);

  const formulaOfTheDay = useMemo(() => {
    if (ext.formulas.length === 0) return null;
    const unmastered = ext.formulas.filter((f) => !f.knownByHeart);
    const pool = unmastered.length > 0 ? unmastered : ext.formulas;
    const dayIndex = new Date().getDate() % pool.length;
    return pool[dayIndex];
  }, [ext.formulas]);

  const handleAddFormula = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fTitle.trim() || !fExpr.trim()) return;
    const item: FormulaItem = {
      id: `fm-${Date.now()}`,
      subjectName: fSubject.trim() || 'Sciences',
      chapter: fChapter.trim() || 'Général',
      title: fTitle.trim(),
      expression: fExpr.trim(),
      proofOrNote: fNote.trim(),
      knownByHeart: false,
      createdAt: Date.now(),
    };
    updateExt((prev) => ({ ...prev, formulas: [item, ...prev.formulas] }));
    setFTitle('');
    setFExpr('');
    setFNote('');
    notify('ok', 'Formule ajoutée à votre banque personnelle.');
  };

  // ---------------- TAB 2: LANGUES & LECTURES ----------------
  const [vLang, setVLang] = useState('Anglais');
  const [vTheme, setVTheme] = useState('');
  const [vWord, setVWord] = useState('');
  const [vTrans, setVTrans] = useState('');
  const [vExample, setVExample] = useState('');
  const [vFilterLang, setVFilterLang] = useState('ALL');
  const [vSearch, setVSearch] = useState('');
  const [quizIdx, setQuizIdx] = useState<number | null>(null);
  const [quizFlipped, setQuizFlipped] = useState(false);

  const [rTitle, setRTitle] = useState('');
  const [rAuthor, setRAuthor] = useState('');
  const [rTotalPages, setRTotalPages] = useState('200');
  const [rQuotes, setRQuotes] = useState('');

  const vocabLanguages = useMemo(() => {
    const s = new Set<string>();
    ext.vocabItems.forEach((v) => s.add(v.language));
    return Array.from(s);
  }, [ext.vocabItems]);

  const filteredVocab = useMemo(() => {
    const q = vSearch.trim().toLowerCase();
    return ext.vocabItems.filter((v) => {
      if (vFilterLang !== 'ALL' && v.language !== vFilterLang) return false;
      if (
        q &&
        !v.word.toLowerCase().includes(q) &&
        !v.translation.toLowerCase().includes(q) &&
        !v.theme.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [ext.vocabItems, vFilterLang, vSearch]);

  const handleAddVocab = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vWord.trim() || !vTrans.trim()) return;
    const entry: VocabEntry = {
      id: `voc-${Date.now()}`,
      language: vLang.trim() || 'Anglais',
      theme: vTheme.trim() || 'Général',
      word: vWord.trim(),
      translation: vTrans.trim(),
      example: vExample.trim(),
      difficult: false,
      createdAt: Date.now(),
    };
    updateExt((prev) => ({ ...prev, vocabItems: [entry, ...prev.vocabItems] }));
    setVWord('');
    setVTrans('');
    setVExample('');
    notify('ok', 'Mot ajouté au carnet de vocabulaire.');
  };

  const handleConvertVocabToDeck = async () => {
    if (filteredVocab.length === 0) return;
    try {
      const deckId = await dbService.createDeck(profile.userId, {
        title: `Vocabulaire · ${vFilterLang === 'ALL' ? 'Toutes langues' : vFilterLang}`,
        subjectId: null,
        description: `${filteredVocab.length} mot(s) converti(s) depuis Langues & Lectures`,
      });
      for (const item of filteredVocab.slice(0, 35)) {
        await dbService.createFlashcard(profile.userId, {
          deckId,
          front: `${item.word} (${item.language})`,
          back: item.example ? `${item.translation}\n\nEx : ${item.example}` : item.translation,
          tag: item.theme || item.language,
        });
      }
      notify('ok', `Paquet créé avec ${Math.min(35, filteredVocab.length)} flashcard(s).`);
    } catch (err: any) {
      notify('err', err?.message || 'Erreur lors de la conversion en flashcards.');
    }
  };

  const handleAddReading = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rTitle.trim()) return;
    const item: ReadingEntry = {
      id: `rd-${Date.now()}`,
      title: rTitle.trim(),
      author: rAuthor.trim(),
      totalPages: Math.max(1, Number(rTotalPages) || 100),
      currentPage: 0,
      quotes: rQuotes.trim(),
      summary: '',
      finished: false,
      updatedAt: Date.now(),
    };
    updateExt((prev) => ({ ...prev, readingItems: [item, ...prev.readingItems] }));
    setRTitle('');
    setRAuthor('');
    setRQuotes('');
    notify('ok', 'Lecture ajoutée.');
  };

  // ---------------- TAB 3: EXAMENS & CONCOURS ----------------
  const [exTitle, setExTitle] = useState('');
  const [exSubject, setExSubject] = useState(subjects[0]?.name || 'Général');
  const [exDate, setExDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  });
  const [exTargetScore, setExTargetScore] = useState('15');
  const [exChaptersInput, setExChaptersInput] = useState('Chapitre 1\nChapitre 2\nAnnales corrigées');
  const [showArchivedExams, setShowArchivedExams] = useState(false);

  const handleAddExamPrep = (e: React.FormEvent) => {
    e.preventDefault();
    if (!exTitle.trim()) return;
    const chapters = exChaptersInput
      .split('\n')
      .map((line, idx) => ({ id: `ec-${Date.now()}-${idx}`, text: line.trim(), done: false }))
      .filter((c) => c.text.length > 0);
    const prep: ExamPrepItem = {
      id: `ep-${Date.now()}`,
      title: exTitle.trim(),
      subjectName: exSubject.trim() || 'Général',
      examDate: exDate,
      targetScore: Math.max(0, Math.min(20, Number(exTargetScore) || 15)),
      mockScore: null,
      chapters,
      bagChecklist: [
        { id: `bg-1-${Date.now()}`, text: 'Convocation & pièce d’identité', done: false },
        { id: `bg-2-${Date.now()}`, text: 'Calculatrice chargée / matériel autorisé', done: false },
        { id: `bg-3-${Date.now()}`, text: 'Stylos, montre & bouteille d’eau', done: false },
      ],
      postExamReview: '',
      archived: false,
    };
    updateExt((prev) => ({ ...prev, examPreps: [prep, ...prev.examPreps] }));
    setExTitle('');
    notify('ok', 'Dossier de préparation d’examen créé.');
  };

  // ---------------- TAB 4: ROUTINE & BIEN-ÊTRE ----------------
  const [newRoutineLabel, setNewRoutineLabel] = useState('');
  const [newRoutinePeriod, setNewRoutinePeriod] = useState<'MORNING' | 'AFTERNOON' | 'EVENING'>('MORNING');

  const routineCompletionPct = useMemo(() => {
    if (ext.dailyRoutine.length === 0) return 0;
    const done = ext.dailyRoutine.filter((r) => r.done).length;
    return Math.round((done / ext.dailyRoutine.length) * 100);
  }, [ext.dailyRoutine]);

  return (
    <div className="space-y-6">
      <header className="pb-5 border-b border-[var(--border)] flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text)]">
            Outils d’étude complémentaires
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Formules scientifiques, langues & lectures, préparation d’examens et routine quotidienne
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center p-1 rounded-md bg-[var(--surface-muted)] border border-[var(--border)] gap-0.5">
          {([
            { id: 'sciences', label: 'Sciences & Formules', icon: Calculator },
            { id: 'languages', label: 'Langues & Lectures', icon: Languages },
            { id: 'exams', label: 'Examens & Concours', icon: Award },
            { id: 'routine', label: 'Routine & Énergie', icon: HeartHandshake },
          ] as const).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3 py-1.5 rounded text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[var(--bg-elevated)] text-[var(--text)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                <Icon size={13} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      {feedback && (
        <div
          className={`p-3 rounded-md border text-xs flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200'
          }`}
        >
          {feedback.type === 'ok' ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* TAB 1: SCIENCES & FORMULES */}
      {tab === 'sciences' && (
        <div className="space-y-6">
          {/* Formula of the day + Exercise stopwatch */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-7 p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-[var(--text)]">
                  Formule du jour
                </h2>
                {formulaOfTheDay && (
                  <span className="text-[11px] font-mono text-[var(--text-muted)]">
                    {formulaOfTheDay.subjectName} · {formulaOfTheDay.chapter}
                  </span>
                )}
              </div>
              {formulaOfTheDay ? (
                <div className="p-3.5 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] space-y-1.5">
                  <p className="text-xs font-semibold text-[var(--text)]">{formulaOfTheDay.title}</p>
                  <p className="font-mono text-sm text-[var(--accent-ink)]">
                    {formulaOfTheDay.expression}
                  </p>
                  {formulaOfTheDay.proofOrNote && (
                    <p className="text-[11px] text-[var(--text-muted)]">{formulaOfTheDay.proofOrNote}</p>
                  )}
                </div>
              ) : (
                <p className="text-xs text-[var(--text-muted)]">
                  Ajoutez vos premières formules ci-dessous pour activer le rappel quotidien et le mode test.
                </p>
              )}
            </section>

            <section className="lg:col-span-5 p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-[var(--text)]">
                  Chrono d’exercice
                </h2>
                <span className="font-mono tabular-nums text-xs text-[var(--text-muted)]">
                  {ext.exerciseStats.count} exo(s) · moy.{' '}
                  {ext.exerciseStats.count > 0
                    ? `${Math.round(ext.exerciseStats.totalSeconds / ext.exerciseStats.count)}s`
                    : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <p className="font-mono tabular-nums text-2xl font-semibold text-[var(--text)]">
                  {String(Math.floor(exSeconds / 60)).padStart(2, '0')}:
                  {String(exSeconds % 60).padStart(2, '0')}
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setExRunning((r) => !r)}
                    className="px-3 py-1.5 rounded-md text-xs font-semibold bg-[var(--accent)] text-white inline-flex items-center gap-1 cursor-pointer"
                  >
                    {exRunning ? <Pause size={12} /> : <Play size={12} />}
                    {exRunning ? 'Pause' : 'Démarrer'}
                  </button>
                  <button
                    type="button"
                    disabled={exSeconds === 0}
                    onClick={() => {
                      updateExt((prev) => ({
                        ...prev,
                        exerciseStats: {
                          count: prev.exerciseStats.count + 1,
                          totalSeconds: prev.exerciseStats.totalSeconds + exSeconds,
                        },
                      }));
                      setExRunning(false);
                      setExSeconds(0);
                      notify('ok', 'Exercice comptabilisé dans votre temps moyen.');
                    }}
                    className="px-2.5 py-1.5 rounded-md text-xs border border-[var(--border)] text-[var(--text)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
                  >
                    Valider (+1)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExRunning(false);
                      setExSeconds(0);
                    }}
                    aria-label="Réinitialiser chrono exercice"
                    className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    <RotateCcw size={13} />
                  </button>
                </div>
              </div>
            </section>
          </div>

          {/* Quick Utility Calculators */}
          <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] grid grid-cols-1 md:grid-cols-3 gap-6 divide-y md:divide-y-0 md:divide-x divide-[var(--border)]">
            <div className="space-y-2 pr-0 md:pr-4">
              <p className="text-xs font-semibold text-[var(--text)]">Règle de trois (A → B, C → ?)</p>
              <div className="grid grid-cols-3 gap-1.5">
                <input
                  type="number"
                  value={r3A}
                  onChange={(e) => setR3A(e.target.value)}
                  className="px-2 py-1 rounded border border-[var(--border)] bg-[var(--bg-elevated)] font-mono tabular-nums text-xs"
                  aria-label="Valeur A"
                />
                <input
                  type="number"
                  value={r3B}
                  onChange={(e) => setR3B(e.target.value)}
                  className="px-2 py-1 rounded border border-[var(--border)] bg-[var(--bg-elevated)] font-mono tabular-nums text-xs"
                  aria-label="Valeur B"
                />
                <input
                  type="number"
                  value={r3C}
                  onChange={(e) => setR3C(e.target.value)}
                  className="px-2 py-1 rounded border border-[var(--border)] bg-[var(--bg-elevated)] font-mono tabular-nums text-xs"
                  aria-label="Valeur C"
                />
              </div>
              <p className="text-xs text-[var(--text-muted)] font-mono tabular-nums">
                Résultat :{' '}
                <span className="font-semibold text-[var(--text)]">
                  {ruleOfThreeResult !== null ? ruleOfThreeResult.toFixed(3) : '—'}
                </span>
              </p>
            </div>

            <div className="space-y-2 pt-4 md:pt-0 md:px-4">
              <p className="text-xs font-semibold text-[var(--text)]">Évolution en %</p>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="number"
                  value={pctInit}
                  onChange={(e) => setPctInit(e.target.value)}
                  placeholder="Initial"
                  className="px-2 py-1 rounded border border-[var(--border)] bg-[var(--bg-elevated)] font-mono tabular-nums text-xs"
                />
                <input
                  type="number"
                  value={pctFinal}
                  onChange={(e) => setPctFinal(e.target.value)}
                  placeholder="Final"
                  className="px-2 py-1 rounded border border-[var(--border)] bg-[var(--bg-elevated)] font-mono tabular-nums text-xs"
                />
              </div>
              <p className="text-xs text-[var(--text-muted)] font-mono tabular-nums">
                Variation :{' '}
                <span className="font-semibold text-[var(--text)]">
                  {pctChangeResult !== null
                    ? `${pctChangeResult >= 0 ? '+' : ''}${pctChangeResult.toFixed(2)}%`
                    : '—'}
                </span>
              </p>
            </div>

            <div className="space-y-2 pt-4 md:pt-0 md:pl-4">
              <p className="text-xs font-semibold text-[var(--text)]">Convertisseur rapide</p>
              <div className="flex items-center gap-1.5">
                <select
                  value={unitCat}
                  onChange={(e) => setUnitCat(e.target.value as any)}
                  className="px-2 py-1 rounded border border-[var(--border)] bg-[var(--bg-elevated)] text-xs"
                >
                  <option value="length">km ↔ m</option>
                  <option value="time">h ↔ min</option>
                  <option value="temp">°C ↔ K</option>
                  <option value="angle">deg ↔ rad</option>
                </select>
                <input
                  type="number"
                  value={unitVal}
                  onChange={(e) => setUnitVal(e.target.value)}
                  className="w-20 px-2 py-1 rounded border border-[var(--border)] bg-[var(--bg-elevated)] font-mono tabular-nums text-xs"
                />
                <button
                  type="button"
                  onClick={() => setUnitDir((d) => (d === 'fwd' ? 'rev' : 'fwd'))}
                  className="px-2 py-1 rounded border border-[var(--border)] text-[11px] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  Inverser
                </button>
              </div>
              <p className="text-xs font-mono tabular-nums font-semibold text-[var(--accent-ink)]">
                = {unitConverted}
              </p>
            </div>
          </section>

          {/* Formula Bank */}
          <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--text)]">
                  Banque de formules & démonstrations ({ext.formulas.length})
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Masquez les résultats pour réviser activement avant un DS
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={formulaSearch}
                  onChange={(e) => setFormulaSearch(e.target.value)}
                  placeholder="Rechercher une formule…"
                  className="px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    setHideFormulaAnswers((h) => !h);
                    setRevealedFormulaIds({});
                  }}
                  className={`px-3 py-1.5 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                    hideFormulaAnswers
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                      : 'border-[var(--border)] text-[var(--text)]'
                  }`}
                >
                  {hideFormulaAnswers ? <EyeOff size={13} /> : <Eye size={13} />}
                  {hideFormulaAnswers ? 'Mode quiz actif' : 'Cacher les résultats'}
                </button>
                <button
                  type="button"
                  disabled={ext.formulas.length === 0}
                  onClick={() => {
                    const text = ext.formulas
                      .map((f) => `[${f.subjectName} - ${f.chapter}] ${f.title}\n${f.expression}\n${f.proofOrNote}`)
                      .join('\n\n---\n\n');
                    triggerDownload('evo-study-formules.txt', text, 'text/plain;charset=utf-8');
                  }}
                  className="px-3 py-1.5 rounded-md border border-[var(--border)] text-xs font-medium text-[var(--text)] hover:bg-[var(--bg-hover)] disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download size={13} /> Exporter
                </button>
              </div>
            </div>

            <form onSubmit={handleAddFormula} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                value={fSubject}
                onChange={(e) => setFSubject(e.target.value)}
                placeholder="Matière"
                className="sm:col-span-2 px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs"
              />
              <input
                type="text"
                value={fChapter}
                onChange={(e) => setFChapter(e.target.value)}
                placeholder="Chapitre"
                className="sm:col-span-2 px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs"
              />
              <input
                type="text"
                required
                value={fTitle}
                onChange={(e) => setFTitle(e.target.value)}
                placeholder="Nom du théorème / formule"
                className="sm:col-span-3 px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs"
              />
              <input
                type="text"
                required
                value={fExpr}
                onChange={(e) => setFExpr(e.target.value)}
                placeholder="Expression (ex: e^(iπ) + 1 = 0)"
                className="sm:col-span-3 px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] font-mono text-xs"
              />
              <button
                type="submit"
                className="sm:col-span-2 px-3 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus size={13} /> Ajouter
              </button>
              <input
                type="text"
                value={fNote}
                onChange={(e) => setFNote(e.target.value)}
                placeholder="Condition d’application ou astuce de preuve (optionnel)"
                className="sm:col-span-12 px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs"
              />
            </form>

            {filteredFormulas.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">
                Aucune formule enregistrée pour le moment.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {filteredFormulas.map((f) => {
                  const visible = !hideFormulaAnswers || revealedFormulaIds[f.id];
                  return (
                    <div key={f.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-0.5 min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-semibold text-[var(--text)]">{f.title}</span>
                          <span className="text-[11px] text-[var(--text-muted)]">
                            {f.subjectName} · {f.chapter}
                          </span>
                        </div>
                        {visible ? (
                          <p className="font-mono text-xs text-[var(--accent-ink)]">{f.expression}</p>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setRevealedFormulaIds((p) => ({ ...p, [f.id]: true }))}
                            className="text-xs text-[var(--accent)] hover:underline cursor-pointer"
                          >
                            Révéler la formule
                          </button>
                        )}
                        {f.proofOrNote && visible && (
                          <p className="text-[11px] text-[var(--text-muted)]">{f.proofOrNote}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={f.knownByHeart}
                            onChange={(e) =>
                              updateExt((prev) => ({
                                ...prev,
                                formulas: prev.formulas.map((x) =>
                                  x.id === f.id ? { ...x, knownByHeart: e.target.checked } : x
                                ),
                              }))
                            }
                            className="accent-[var(--accent)]"
                          />
                          Sue par cœur
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            updateExt((prev) => ({
                              ...prev,
                              formulas: prev.formulas.filter((x) => x.id !== f.id),
                            }))
                          }
                          aria-label="Supprimer formule"
                          className="p-1 text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Common Errors Checklist */}
          <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-3">
            <h2 className="font-display text-sm font-semibold text-[var(--text)]">
              Checklist des erreurs fréquentes à éviter en DS
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!errText.trim()) return;
                updateExt((prev) => ({
                  ...prev,
                  commonErrorsChecklist: [
                    {
                      id: `err-${Date.now()}`,
                      subject: errSubject.trim() || 'Général',
                      text: errText.trim(),
                      fixed: false,
                    },
                    ...prev.commonErrorsChecklist,
                  ],
                }));
                setErrText('');
              }}
              className="flex flex-wrap gap-2"
            >
              <input
                type="text"
                value={errSubject}
                onChange={(e) => setErrSubject(e.target.value)}
                placeholder="Matière"
                className="w-36 px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs"
              />
              <input
                type="text"
                value={errText}
                onChange={(e) => setErrText(e.target.value)}
                placeholder="Ex: Vérifier le domaine de définition avant de dériver…"
                className="flex-1 min-w-[200px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-md text-xs font-semibold bg-[var(--accent)] text-white cursor-pointer"
              >
                Ajouter
              </button>
            </form>
            {ext.commonErrorsChecklist.length > 0 && (
              <div className="divide-y divide-[var(--border)]">
                {ext.commonErrorsChecklist.map((item) => (
                  <div key={item.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={item.fixed}
                        onChange={(e) =>
                          updateExt((prev) => ({
                            ...prev,
                            commonErrorsChecklist: prev.commonErrorsChecklist.map((x) =>
                              x.id === item.id ? { ...x, fixed: e.target.checked } : x
                            ),
                          }))
                        }
                        className="accent-[var(--accent)]"
                      />
                      <span className={item.fixed ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text)]'}>
                        <strong>{item.subject} :</strong> {item.text}
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        updateExt((prev) => ({
                          ...prev,
                          commonErrorsChecklist: prev.commonErrorsChecklist.filter((x) => x.id !== item.id),
                        }))
                      }
                      className="text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: LANGUES & LECTURES */}
      {tab === 'languages' && (
        <div className="space-y-6">
          {/* Vocabulary Section */}
          <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--text)]">
                  Carnet de vocabulaire ({ext.vocabItems.length})
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Quiz rapide ou transformation en paquet de flashcards SM-2 en un clic
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={vFilterLang}
                  onChange={(e) => setVFilterLang(e.target.value)}
                  className="px-2.5 py-1.5 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs"
                >
                  <option value="ALL">Toutes langues</option>
                  {vocabLanguages.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={vSearch}
                  onChange={(e) => setVSearch(e.target.value)}
                  placeholder="Filtrer…"
                  className="px-2.5 py-1.5 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs"
                />
                <button
                  type="button"
                  disabled={filteredVocab.length === 0}
                  onClick={() => {
                    setQuizIdx(0);
                    setQuizFlipped(false);
                  }}
                  className="px-3 py-1.5 rounded-md border border-[var(--border)] text-xs font-medium hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
                >
                  Quiz rapide
                </button>
                <button
                  type="button"
                  disabled={filteredVocab.length === 0}
                  onClick={handleConvertVocabToDeck}
                  className="px-3 py-1.5 rounded-md text-xs font-semibold bg-[var(--accent)] text-white disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Layers size={13} /> Créer paquet Flashcards
                </button>
              </div>
            </div>

            {quizIdx !== null && filteredVocab[quizIdx] && (
              <div className="p-4 rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] space-y-3">
                <div className="flex items-center justify-between text-xs text-[var(--accent-ink)]">
                  <span>
                    Quiz vocabulaire · {quizIdx + 1} / {filteredVocab.length} ({filteredVocab[quizIdx].language})
                  </span>
                  <button type="button" onClick={() => setQuizIdx(null)} className="underline cursor-pointer">
                    Quitter
                  </button>
                </div>
                <p className="font-display text-lg font-semibold text-[var(--text)]">
                  {quizFlipped ? filteredVocab[quizIdx].translation : filteredVocab[quizIdx].word}
                </p>
                {quizFlipped && filteredVocab[quizIdx].example && (
                  <p className="text-xs text-[var(--text-secondary)] italic">
                    {filteredVocab[quizIdx].example}
                  </p>
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setQuizFlipped((f) => !f)}
                    className="px-3 py-1.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border)] text-xs font-medium cursor-pointer"
                  >
                    {quizFlipped ? 'Voir le mot' : 'Voir la traduction'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuizFlipped(false);
                      setQuizIdx((i) => (i !== null && i + 1 < filteredVocab.length ? i + 1 : 0));
                    }}
                    className="px-3 py-1.5 rounded-md bg-[var(--accent)] text-white text-xs font-semibold cursor-pointer"
                  >
                    Suivant
                  </button>
                </div>
              </div>
            )}

            <form onSubmit={handleAddVocab} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                value={vLang}
                onChange={(e) => setVLang(e.target.value)}
                placeholder="Langue"
                className="sm:col-span-2 px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs"
              />
              <input
                type="text"
                value={vTheme}
                onChange={(e) => setVTheme(e.target.value)}
                placeholder="Thème"
                className="sm:col-span-2 px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs"
              />
              <input
                type="text"
                required
                value={vWord}
                onChange={(e) => setVWord(e.target.value)}
                placeholder="Mot / expression"
                className="sm:col-span-3 px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs"
              />
              <input
                type="text"
                required
                value={vTrans}
                onChange={(e) => setVTrans(e.target.value)}
                placeholder="Traduction"
                className="sm:col-span-3 px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs"
              />
              <button
                type="submit"
                className="sm:col-span-2 px-3 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] text-white cursor-pointer"
              >
                + Ajouter
              </button>
              <input
                type="text"
                value={vExample}
                onChange={(e) => setVExample(e.target.value)}
                placeholder="Phrase d’exemple (optionnel)"
                className="sm:col-span-12 px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs"
              />
            </form>

            {filteredVocab.length > 0 && (
              <div className="divide-y divide-[var(--border)]">
                {filteredVocab.map((v) => (
                  <div key={v.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-[var(--text)]">
                        {v.word} <span className="text-[var(--text-muted)]">→</span> {v.translation}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {v.language} · {v.theme}
                        {v.example ? ` · « ${v.example} »` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          updateExt((prev) => ({
                            ...prev,
                            vocabItems: prev.vocabItems.map((x) =>
                              x.id === v.id ? { ...x, difficult: !x.difficult } : x
                            ),
                          }))
                        }
                        className={`px-2 py-0.5 rounded border text-[11px] cursor-pointer ${
                          v.difficult
                            ? 'border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                            : 'border-[var(--border)] text-[var(--text-muted)]'
                        }`}
                      >
                        {v.difficult ? 'Difficile' : 'Normal'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateExt((prev) => ({
                            ...prev,
                            vocabItems: prev.vocabItems.filter((x) => x.id !== v.id),
                          }))
                        }
                        className="text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Reading Tracker */}
          <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
            <div className="flex items-center gap-2 border-b border-[var(--border)] pb-3">
              <BookOpen size={15} className="text-[var(--accent)]" />
              <h2 className="font-display text-base font-semibold text-[var(--text)]">
                Suivi de lectures, livres & articles ({ext.readingItems.length})
              </h2>
            </div>

            <form onSubmit={handleAddReading} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                required
                value={rTitle}
                onChange={(e) => setRTitle(e.target.value)}
                placeholder="Titre de l’ouvrage ou article"
                className="sm:col-span-4 px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs"
              />
              <input
                type="text"
                value={rAuthor}
                onChange={(e) => setRAuthor(e.target.value)}
                placeholder="Auteur"
                className="sm:col-span-3 px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs"
              />
              <input
                type="number"
                min={1}
                value={rTotalPages}
                onChange={(e) => setRTotalPages(e.target.value)}
                placeholder="Pages"
                className="sm:col-span-2 px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] font-mono tabular-nums text-xs"
              />
              <button
                type="submit"
                className="sm:col-span-3 px-3 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] text-white cursor-pointer"
              >
                + Ajouter lecture
              </button>
              <input
                type="text"
                value={rQuotes}
                onChange={(e) => setRQuotes(e.target.value)}
                placeholder="Citation ou note initiale (optionnel)"
                className="sm:col-span-12 px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs"
              />
            </form>

            {ext.readingItems.length > 0 && (
              <div className="divide-y divide-[var(--border)]">
                {ext.readingItems.map((rd) => {
                  const pct = Math.min(100, Math.round((rd.currentPage / Math.max(1, rd.totalPages)) * 100));
                  return (
                    <div key={rd.id} className="py-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div>
                          <p className="font-semibold text-[var(--text)]">
                            {rd.title} {rd.author ? <span className="font-normal text-[var(--text-muted)]">· {rd.author}</span> : null}
                          </p>
                          <p className="font-mono tabular-nums text-[11px] text-[var(--text-muted)]">
                            Page {rd.currentPage} / {rd.totalPages} ({pct}%)
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={0}
                            max={rd.totalPages}
                            value={rd.currentPage}
                            onChange={(e) => {
                              const page = Math.max(0, Math.min(rd.totalPages, Number(e.target.value) || 0));
                              updateExt((prev) => ({
                                ...prev,
                                readingItems: prev.readingItems.map((x) =>
                                  x.id === rd.id
                                    ? { ...x, currentPage: page, finished: page >= rd.totalPages, updatedAt: Date.now() }
                                    : x
                                ),
                              }));
                            }}
                            className="w-20 px-2 py-1 rounded border border-[var(--border)] bg-[var(--bg-elevated)] font-mono tabular-nums text-xs"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateExt((prev) => ({
                                ...prev,
                                readingItems: prev.readingItems.filter((x) => x.id !== rd.id),
                              }))
                            }
                            className="text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[var(--surface-muted)] overflow-hidden">
                        <div className="h-full bg-[var(--accent)]" style={{ width: `${pct}%` }} />
                      </div>
                      {rd.quotes && (
                        <p className="text-[11px] text-[var(--text-secondary)] italic">« {rd.quotes} »</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: EXAMENS & CONCOURS */}
      {tab === 'exams' && (
        <div className="space-y-6">
          <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--text)]">
                  Préparation aux examens & concours
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Compte à rebours J-X, chapitres à boucler, checklist de la veille et bilan post-épreuve
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={showArchivedExams}
                  onChange={(e) => setShowArchivedExams(e.target.checked)}
                  className="accent-[var(--accent)]"
                />
                Afficher les examens archivés
              </label>
            </div>

            <form onSubmit={handleAddExamPrep} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                required
                value={exTitle}
                onChange={(e) => setExTitle(e.target.value)}
                placeholder="Intitulé (ex: Partiel Analyse S2)"
                className="sm:col-span-4 px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs"
              />
              <input
                type="text"
                value={exSubject}
                onChange={(e) => setExSubject(e.target.value)}
                placeholder="Matière"
                className="sm:col-span-3 px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs"
              />
              <input
                type="date"
                required
                value={exDate}
                onChange={(e) => setExDate(e.target.value)}
                className="sm:col-span-3 px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] font-mono text-xs"
              />
              <input
                type="number"
                min={0}
                max={20}
                step={0.5}
                value={exTargetScore}
                onChange={(e) => setExTargetScore(e.target.value)}
                title="Note cible (/20)"
                className="sm:col-span-2 px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] font-mono text-xs"
              />
              <textarea
                rows={2}
                value={exChaptersInput}
                onChange={(e) => setExChaptersInput(e.target.value)}
                placeholder="Chapitres au programme (un par ligne)"
                className="sm:col-span-10 px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs"
              />
              <button
                type="submit"
                className="sm:col-span-2 px-3 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] text-white cursor-pointer"
              >
                + Créer dossier
              </button>
            </form>
          </section>

          {ext.examPreps
            .filter((ep) => showArchivedExams || !ep.archived)
            .map((ep) => {
              const dLeft = daysUntil(ep.examDate);
              const doneCount = ep.chapters.filter((c) => c.done).length;
              const pct = ep.chapters.length > 0 ? Math.round((doneCount / ep.chapters.length) * 100) : 0;
              return (
                <section
                  key={ep.id}
                  className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-display text-base font-semibold text-[var(--text)]">{ep.title}</h3>
                        <span className="font-mono tabular-nums text-xs px-2 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent-ink)]">
                          {dLeft >= 0 ? `J-${dLeft}` : `Passé (+${Math.abs(dLeft)}j)`}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-muted)]">
                        {ep.subjectName} · Date : <span className="font-mono">{ep.examDate}</span> · Objectif{' '}
                        <span className="font-mono tabular-nums">{ep.targetScore}/20</span> · Avancement{' '}
                        <span className="font-mono tabular-nums">{pct}%</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <label className="text-[var(--text-muted)]">Examen blanc :</label>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        step={0.5}
                        value={ep.mockScore ?? ''}
                        placeholder="—/20"
                        onChange={(e) => {
                          const val = e.target.value === '' ? null : Number(e.target.value);
                          updateExt((prev) => ({
                            ...prev,
                            examPreps: prev.examPreps.map((x) => (x.id === ep.id ? { ...x, mockScore: val } : x)),
                          }));
                        }}
                        className="w-20 px-2 py-1 rounded border border-[var(--border)] bg-[var(--bg-elevated)] font-mono tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateExt((prev) => ({
                            ...prev,
                            examPreps: prev.examPreps.map((x) =>
                              x.id === ep.id ? { ...x, archived: !x.archived } : x
                            ),
                          }))
                        }
                        className="px-2.5 py-1 rounded border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                      >
                        {ep.archived ? 'Restaurer' : 'Archiver'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateExt((prev) => ({
                            ...prev,
                            examPreps: prev.examPreps.filter((x) => x.id !== ep.id),
                          }))
                        }
                        className="text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-[var(--text)]">Programme à réviser</p>
                      {ep.chapters.map((ch) => (
                        <label key={ch.id} className="flex items-center gap-2 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={ch.done}
                            onChange={(e) =>
                              updateExt((prev) => ({
                                ...prev,
                                examPreps: prev.examPreps.map((x) =>
                                  x.id === ep.id
                                    ? {
                                        ...x,
                                        chapters: x.chapters.map((c) =>
                                          c.id === ch.id ? { ...c, done: e.target.checked } : c
                                        ),
                                      }
                                    : x
                                ),
                              }))
                            }
                            className="accent-[var(--accent)]"
                          />
                          <span className={ch.done ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text)]'}>
                            {ch.text}
                          </span>
                        </label>
                      ))}
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-[var(--text)]">Checklist veille d’examen</p>
                      {ep.bagChecklist.map((item) => (
                        <label key={item.id} className="flex items-center gap-2 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={item.done}
                            onChange={(e) =>
                              updateExt((prev) => ({
                                ...prev,
                                examPreps: prev.examPreps.map((x) =>
                                  x.id === ep.id
                                    ? {
                                        ...x,
                                        bagChecklist: x.bagChecklist.map((b) =>
                                          b.id === item.id ? { ...b, done: e.target.checked } : b
                                        ),
                                      }
                                    : x
                                ),
                              }))
                            }
                            className="accent-[var(--accent)]"
                          />
                          <span className={item.done ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text)]'}>
                            {item.text}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                      Bilan post-examen (points réussis / à ajuster)
                    </label>
                    <input
                      type="text"
                      value={ep.postExamReview}
                      onChange={(e) =>
                        updateExt((prev) => ({
                          ...prev,
                          examPreps: prev.examPreps.map((x) =>
                            x.id === ep.id ? { ...x, postExamReview: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="Note rapide après l’épreuve…"
                      className="w-full px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs"
                    />
                  </div>
                </section>
              );
            })}
        </div>
      )}

      {/* TAB 4: ROUTINE & BIEN-ÊTRE */}
      {tab === 'routine' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--text)]">
                  Routine quotidienne d’étude ({routineCompletionPct}%)
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Matin, après-midi et soir · réinitialisable en un clic
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  updateExt((prev) => ({
                    ...prev,
                    dailyRoutine: prev.dailyRoutine.map((r) => ({ ...r, done: false })),
                  }))
                }
                className="px-3 py-1.5 rounded-md border border-[var(--border)] text-xs text-[var(--text)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                Tout décocher
              </button>
            </div>

            <div className="h-1.5 w-full rounded-full bg-[var(--surface-muted)] overflow-hidden">
              <div className="h-full bg-[var(--accent)]" style={{ width: `${routineCompletionPct}%` }} />
            </div>

            {(['MORNING', 'AFTERNOON', 'EVENING'] as const).map((period) => {
              const items = ext.dailyRoutine.filter((r) => r.period === period);
              const label = period === 'MORNING' ? 'Matin' : period === 'AFTERNOON' ? 'Après-midi' : 'Soir';
              return (
                <div key={period} className="space-y-2 pt-2">
                  <p className="text-xs font-semibold text-[var(--text-secondary)]">{label}</p>
                  {items.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-2 text-xs">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.done}
                          onChange={(e) =>
                            updateExt((prev) => ({
                              ...prev,
                              dailyRoutine: prev.dailyRoutine.map((r) =>
                                r.id === item.id ? { ...r, done: e.target.checked } : r
                              ),
                            }))
                          }
                          className="accent-[var(--accent)]"
                        />
                        <span className={item.done ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text)]'}>
                          {item.label}
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          updateExt((prev) => ({
                            ...prev,
                            dailyRoutine: prev.dailyRoutine.filter((r) => r.id !== item.id),
                          }))
                        }
                        className="text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              );
            })}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newRoutineLabel.trim()) return;
                updateExt((prev) => ({
                  ...prev,
                  dailyRoutine: [
                    ...prev.dailyRoutine,
                    {
                      id: `rt-${Date.now()}`,
                      period: newRoutinePeriod,
                      label: newRoutineLabel.trim(),
                      done: false,
                    },
                  ],
                }));
                setNewRoutineLabel('');
              }}
              className="flex flex-wrap gap-2 pt-3 border-t border-[var(--border)]"
            >
              <select
                value={newRoutinePeriod}
                onChange={(e) => setNewRoutinePeriod(e.target.value as any)}
                className="px-2.5 py-1.5 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs"
              >
                <option value="MORNING">Matin</option>
                <option value="AFTERNOON">Après-midi</option>
                <option value="EVENING">Soir</option>
              </select>
              <input
                type="text"
                value={newRoutineLabel}
                onChange={(e) => setNewRoutineLabel(e.target.value)}
                placeholder="Nouvelle habitude d’étude…"
                className="flex-1 min-w-[180px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-md text-xs font-semibold bg-[var(--accent)] text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <Check size={13} /> Ajouter
              </button>
            </form>
          </section>

          <section className="lg:col-span-5 p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
            <h2 className="font-display text-base font-semibold text-[var(--text)] border-b border-[var(--border)] pb-3">
              Bilan & rythme sain
            </h2>

            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
                Niveau d’énergie du jour
              </label>
              <div className="grid grid-cols-3 gap-2">
                {([
                  { id: 'LOW', label: 'Calme / Bas' },
                  { id: 'MEDIUM', label: 'Équilibré' },
                  { id: 'HIGH', label: 'Élevé' },
                ] as const).map((lvl) => (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() =>
                      updateExt((prev) => ({
                        ...prev,
                        dayCheckIn: { ...prev.dayCheckIn, energy: lvl.id },
                      }))
                    }
                    className={`py-1.5 px-2 rounded-md border text-xs cursor-pointer ${
                      ext.dayCheckIn.energy === lvl.id
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)] font-medium'
                        : 'border-[var(--border)] text-[var(--text-muted)]'
                    }`}
                  >
                    {lvl.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                Ce qui a bien fonctionné aujourd’hui
              </label>
              <textarea
                rows={2}
                value={ext.dayCheckIn.victories}
                onChange={(e) =>
                  updateExt((prev) => ({
                    ...prev,
                    dayCheckIn: { ...prev.dayCheckIn, victories: e.target.value },
                  }))
                }
                placeholder="Ex: J’ai terminé les exercices d’analyse sans distraction."
                className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                Ce que je laisse consciemment pour demain
              </label>
              <textarea
                rows={2}
                value={ext.dayCheckIn.leaveAside}
                onChange={(e) =>
                  updateExt((prev) => ({
                    ...prev,
                    dayCheckIn: { ...prev.dayCheckIn, leaveAside: e.target.value },
                  }))
                }
                placeholder="Ex: Relire le TD 4 demain matin à 9h."
                className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[var(--border)] text-xs">
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                  Pause hydratation / yeux (min)
                </label>
                <input
                  type="number"
                  min={20}
                  max={120}
                  value={ext.uiPrefs.hydrationBreakMinutes}
                  onChange={(e) =>
                    updateExt((prev) => ({
                      ...prev,
                      uiPrefs: {
                        ...prev.uiPrefs,
                        hydrationBreakMinutes: Math.max(20, Math.min(120, Number(e.target.value) || 50)),
                      },
                    }))
                  }
                  className="w-full px-2.5 py-1.5 rounded border border-[var(--border)] bg-[var(--bg-elevated)] font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                  Heure d’arrêt conseillée
                </label>
                <input
                  type="number"
                  min={17}
                  max={24}
                  value={ext.uiPrefs.eveningCutoffHour}
                  onChange={(e) =>
                    updateExt((prev) => ({
                      ...prev,
                      uiPrefs: {
                        ...prev.uiPrefs,
                        eveningCutoffHour: Math.max(17, Math.min(24, Number(e.target.value) || 22)),
                      },
                    }))
                  }
                  className="w-full px-2.5 py-1.5 rounded border border-[var(--border)] bg-[var(--bg-elevated)] font-mono tabular-nums"
                />
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
