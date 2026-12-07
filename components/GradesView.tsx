import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Edit3,
  Trash2,
  Calculator,
  TrendingUp,
  TrendingDown,
  Minus,
  X,
  Check,
  AlertTriangle,
  Download,
  ArrowUpDown,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { AssessmentType, GradeEntry, Profile, Subject } from '../types';
import { dbService } from '../services/database';
import { isPremiumActive, mergeCustomization } from '../services/planFeatures';
import { useWorkspaceExtensions } from '../services/workspaceExtensions';
import { PremiumBadge, PremiumGateCard } from './PremiumGate';

interface GradesViewProps {
  profile: Profile;
  subjects: Subject[];
  grades: GradeEntry[];
  selectedSubjectFilter: string;
  onSubjectFilterChange: (id: string) => void;
  externalNewGradeSignal: number;
  onUpgradeBilling?: () => void;
  onRequestDemo?: () => void;
  onActivateCode?: () => void;
}

const SOBER_COLORS = ['#C96442', '#0F766E', '#1E3A8A', '#92400E', '#475569', '#881337'];
const PERIOD_PRESETS = ['Trimestre 1', 'Trimestre 2', 'Trimestre 3', 'Semestre 1', 'Semestre 2'];
const ASSESSMENT_TYPES: Array<{ id: AssessmentType; label: string }> = [
  { id: 'DS', label: 'DS (Devoir Surveillé)' },
  { id: 'DM', label: 'DM (Devoir Maison)' },
  { id: 'TP', label: 'TP / Pratique' },
  { id: 'INTERRO', label: 'Interrogation' },
  { id: 'EXAM', label: 'Examen / Partiel' },
];

function toOutOf20(score: number, maxScore: number): number {
  if (!maxScore || maxScore <= 0) return 0;
  return (score / maxScore) * 20;
}

function formatScore20(val: number | null): string {
  if (val === null || Number.isNaN(val)) return '—';
  return `${val.toFixed(2).replace('.', ',')} / 20`;
}

export const GradesView: React.FC<GradesViewProps> = ({
  profile,
  subjects,
  grades,
  selectedSubjectFilter,
  onSubjectFilterChange,
  externalNewGradeSignal,
  onUpgradeBilling = () => {},
  onRequestDemo,
  onActivateCode,
}) => {
  const hasPremium = isPremiumActive(profile);
  const custom = useMemo(() => mergeCustomization(profile.customization), [profile.customization]);
  const { ext, updateExt } = useWorkspaceExtensions(profile.userId);
  const [periodFilter, setPeriodFilter] = useState<string>('ALL');
  const [showArchivedPeriods, setShowArchivedPeriods] = useState(false);
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [sortField, setSortField] = useState<'date' | 'subject' | 'score20' | 'coefficient'>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [inlineSimSubjectId, setInlineSimSubjectId] = useState<string | null>(null);
  const [inlineSimScore, setInlineSimScore] = useState<string>('16');
  const [inlineSimCoeff, setInlineSimCoeff] = useState<string>('1');

  // Grade modal state
  const [gradeModalOpen, setGradeModalOpen] = useState(false);
  const [editingGrade, setEditingGrade] = useState<GradeEntry | null>(null);
  const [gradeSubjectId, setGradeSubjectId] = useState('');
  const [gradeTitle, setGradeTitle] = useState('');
  const [gradeAssessmentType, setGradeAssessmentType] = useState<AssessmentType>('DS');
  const [gradeSpecialTag, setGradeSpecialTag] = useState<'ORAL' | 'MOCK_EXAM' | ''>('');
  const [gradeExempt, setGradeExempt] = useState(false);
  const [gradeScore, setGradeScore] = useState('15');
  const [gradeMaxScore, setGradeMaxScore] = useState('20');
  const [gradeCoeff, setGradeCoeff] = useState('1');
  const [gradePeriod, setGradePeriod] = useState('Semestre 1');
  const [gradeDate, setGradeDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [gradeNotes, setGradeNotes] = useState('');

  // Subject modal state
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [subName, setSubName] = useState('');
  const [subCoeff, setSubCoeff] = useState('1');
  const [subTarget, setSubTarget] = useState('15');
  const [subGoalHours, setSubGoalHours] = useState('4');
  const [subColor, setSubColor] = useState(SOBER_COLORS[0]);

  // Free Ad-Hoc Quick Calculator (#12 Practical)
  const [quickRows, setQuickRows] = useState<Array<{ id: string; label: string; score: string; max: string; coeff: string }>>([
    { id: 'q1', label: 'Épreuve 1', score: '14', max: '20', coeff: '2' },
    { id: 'q2', label: 'Épreuve 2', score: '16', max: '20', coeff: '1' },
  ]);

  // Premium Simulator state (#11 + #9)
  const [simSubjectId, setSimSubjectId] = useState<string>('');
  const [simTargetAvg, setSimTargetAvg] = useState<string>('15');
  const [simNextCoeff, setSimNextCoeff] = useState<string>('2');
  const [simNextMaxScore, setSimNextMaxScore] = useState<string>('20');
  const [scenarioRealistic, setScenarioRealistic] = useState('13');
  const [scenarioOptimistic, setScenarioOptimistic] = useState('16.5');
  const [scenarioPrudent, setScenarioPrudent] = useState('10.5');

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

  useEffect(() => {
    if (externalNewGradeSignal > 0) {
      openGradeModal();
    }
  }, [externalNewGradeSignal]);

  // Keep simulator target synchronized when switching subject
  useEffect(() => {
    if (!simSubjectId) return;
    const found = subjects.find((s) => s.id === simSubjectId);
    if (found) {
      setSimTargetAvg(String(found.targetAverage ?? 15));
    }
  }, [simSubjectId, subjects]);

  const subjectMap = useMemo(() => {
    const map = new Map<string, Subject>();
    subjects.forEach((s) => map.set(s.id, s));
    return map;
  }, [subjects]);

  const periods = useMemo(() => {
    const set = new Set<string>();
    grades.forEach((g) => {
      if (g.period) set.add(g.period);
    });
    return Array.from(set);
  }, [grades]);

  const exemptSet = useMemo(() => new Set(ext.exemptGradeIds), [ext.exemptGradeIds]);

  const filteredGrades = useMemo(() => {
    return grades.filter((g) => {
      if (selectedSubjectFilter && g.subjectId !== selectedSubjectFilter) return false;
      if (periodFilter !== 'ALL' && g.period !== periodFilter) return false;
      if (typeFilter !== 'ALL') {
        const tag = ext.gradeTags[g.id] || '';
        if (typeFilter === 'ORAL' || typeFilter === 'MOCK_EXAM') {
          if (tag !== typeFilter) return false;
        } else if ((g.assessmentType || 'DS') !== typeFilter) {
          return false;
        }
      }
      if (dateFrom && (g.date || '') < dateFrom) return false;
      if (dateTo && (g.date || '') > dateTo) return false;
      return true;
    });
  }, [grades, selectedSubjectFilter, periodFilter, typeFilter, dateFrom, dateTo, ext.gradeTags]);

  const sortedFilteredGrades = useMemo(() => {
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...filteredGrades].sort((a, b) => {
      if (sortField === 'date') {
        const cmp = (a.date || '').localeCompare(b.date || '');
        return (cmp !== 0 ? cmp : a.createdAt - b.createdAt) * dir;
      }
      if (sortField === 'subject') {
        const nameA = subjectMap.get(a.subjectId)?.name || '';
        const nameB = subjectMap.get(b.subjectId)?.name || '';
        return nameA.localeCompare(nameB, 'fr') * dir;
      }
      if (sortField === 'score20') {
        return (toOutOf20(a.score, a.maxScore) - toOutOf20(b.score, b.maxScore)) * dir;
      }
      return ((a.coefficient || 1) - (b.coefficient || 1)) * dir;
    });
  }, [filteredGrades, sortField, sortDir, subjectMap]);

  const toggleSort = (field: 'date' | 'subject' | 'score20' | 'coefficient') => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'subject' ? 'asc' : 'desc');
    }
  };

  const getEffectiveGradeWeight = (g: GradeEntry) => {
    const base = g.coefficient || 1;
    if (hasPremium && custom.gradingRules.enabled) {
      const typeW = custom.gradingRules.typeWeights[g.assessmentType || 'DS'] ?? 1;
      return base * typeW;
    }
    return base;
  };

  // Averages per subject (respecting periodFilter, exempt grades & grading rules)
  const subjectStats = useMemo(() => {
    return subjects.map((sub) => {
      const subGrades = grades.filter(
        (g) =>
          g.subjectId === sub.id &&
          (periodFilter === 'ALL' || g.period === periodFilter) &&
          !exemptSet.has(g.id)
      );
      let weightedSum = 0;
      let weightTotal = 0;
      let simpleSum = 0;
      let min20: number | null = null;
      let max20: number | null = null;
      subGrades.forEach((g) => {
        const val20 = toOutOf20(g.score, g.maxScore);
        const w = getEffectiveGradeWeight(g);
        weightedSum += val20 * w;
        weightTotal += w;
        simpleSum += val20;
        min20 = min20 === null ? val20 : Math.min(min20, val20);
        max20 = max20 === null ? val20 : Math.max(max20, val20);
      });
      const avg = weightTotal > 0 ? weightedSum / weightTotal : null;
      const simpleAvg = subGrades.length > 0 ? simpleSum / subGrades.length : null;
      const spread20 = min20 !== null && max20 !== null ? max20 - min20 : null;
      const gap = avg !== null ? avg - (sub.targetAverage ?? 15) : null;
      const isEliminatory =
        hasPremium &&
        custom.gradingRules.enabled &&
        avg !== null &&
        avg < custom.gradingRules.eliminatoryScore;
      const isBelowPass =
        hasPremium &&
        custom.gradingRules.enabled &&
        avg !== null &&
        avg < custom.gradingRules.minPassingScore;
      return {
        subject: sub,
        count: subGrades.length,
        avg,
        simpleAvg,
        min20,
        max20,
        spread20,
        gap,
        weightedSum,
        weightTotal,
        isEliminatory,
        isBelowPass,
      };
    });
  }, [subjects, grades, periodFilter, hasPremium, custom.gradingRules, exemptSet]);

  // Global weighted & unweighted averages (subject coefficients apply across subjects)
  const globalMetrics = useMemo(() => {
    const withGrades = subjectStats.filter((s) => s.avg !== null);
    let weightedSum = 0;
    let totalSubCoeff = 0;
    let targetWeightedSum = 0;

    withGrades.forEach((item) => {
      const subCoeff = item.subject.coefficient || 1;
      weightedSum += (item.avg as number) * subCoeff;
      targetWeightedSum += (item.subject.targetAverage ?? 15) * subCoeff;
      totalSubCoeff += subCoeff;
    });

    const periodGrades = grades.filter(
      (g) => (periodFilter === 'ALL' || g.period === periodFilter) && !exemptSet.has(g.id)
    );
    const simpleSum = periodGrades.reduce((acc, g) => acc + toOutOf20(g.score, g.maxScore), 0);

    const globalWeighted = totalSubCoeff > 0 ? weightedSum / totalSubCoeff : null;
    const customPeriodTarget = periodFilter !== 'ALL' ? ext.periodTargets[periodFilter] : undefined;
    const globalTarget =
      customPeriodTarget !== undefined
        ? customPeriodTarget
        : totalSubCoeff > 0
        ? targetWeightedSum / totalSubCoeff
        : null;
    const globalSimple = periodGrades.length > 0 ? simpleSum / periodGrades.length : null;

    const countedFiltered = filteredGrades.filter((g) => !exemptSet.has(g.id));
    let min20: number | null = null;
    let max20: number | null = null;
    countedFiltered.forEach((g) => {
      const v = toOutOf20(g.score, g.maxScore);
      min20 = min20 === null ? v : Math.min(min20, v);
      max20 = max20 === null ? v : Math.max(max20, v);
    });
    const spread20 = min20 !== null && max20 !== null ? max20 - min20 : null;

    // Trend vs previous grade chronologically
    const chrono = [...countedFiltered].sort(
      (a, b) => (a.date || '').localeCompare(b.date || '') || a.createdAt - b.createdAt
    );
    let trendDelta: number | null = null;
    if (chrono.length >= 2) {
      const last = toOutOf20(chrono[chrono.length - 1].score, chrono[chrono.length - 1].maxScore);
      const prev = toOutOf20(chrono[chrono.length - 2].score, chrono[chrono.length - 2].maxScore);
      trendDelta = last - prev;
    }

    return {
      globalWeighted,
      globalTarget,
      globalSimple,
      min20,
      max20,
      spread20,
      trendDelta,
      count: countedFiltered.length,
    };
  }, [subjectStats, grades, filteredGrades, periodFilter, exemptSet, ext.periodTargets]);

  const periodComparison = useMemo(() => {
    return periods.map((p) => {
      const items = grades.filter((g) => g.period === p && !exemptSet.has(g.id));
      let sum = 0;
      let wSum = 0;
      items.forEach((g) => {
        const subCoeff = subjectMap.get(g.subjectId)?.coefficient || 1;
        const w = (g.coefficient || 1) * subCoeff;
        sum += toOutOf20(g.score, g.maxScore) * w;
        wSum += w;
      });
      const avg = wSum > 0 ? sum / wSum : null;
      const target = ext.periodTargets[p] ?? 14;
      return { period: p, count: items.length, avg, target };
    });
  }, [periods, grades, exemptSet, subjectMap, ext.periodTargets]);

  const toggleGradeExempt = (gradeId: string) => {
    updateExt((prev) => {
      const exists = prev.exemptGradeIds.includes(gradeId);
      return {
        ...prev,
        exemptGradeIds: exists
          ? prev.exemptGradeIds.filter((id) => id !== gradeId)
          : [...prev.exemptGradeIds, gradeId],
      };
    });
  };

  // Charts Data
  const evolutionChartData = useMemo(() => {
    const sorted = [...filteredGrades].sort(
      (a, b) => (a.date || '').localeCompare(b.date || '') || a.createdAt - b.createdAt
    );
    return sorted.map((g) => ({
      date: g.date || new Date(g.createdAt).toISOString().slice(0, 10),
      label: g.title.length > 14 ? `${g.title.slice(0, 14)}…` : g.title,
      note20: Number(toOutOf20(g.score, g.maxScore).toFixed(2)),
    }));
  }, [filteredGrades]);

  const subjectComparisonData = useMemo(() => {
    return subjectStats
      .filter((s) => s.avg !== null || subjects.length <= 8)
      .map((s) => ({
        name: s.subject.name.length > 14 ? `${s.subject.name.slice(0, 14)}…` : s.subject.name,
        moyenne: s.avg !== null ? Number(s.avg.toFixed(2)) : 0,
        objectif: Number((s.subject.targetAverage ?? 15).toFixed(2)),
      }));
  }, [subjectStats, subjects.length]);

  // Grade Simulator Computation
  const simulatorResult = useMemo(() => {
    const target = Math.max(0, Math.min(20, Number(simTargetAvg) || 15));
    const nextCoeff = Math.max(0.1, Number(simNextCoeff) || 1);
    const nextMax = Math.max(1, Number(simNextMaxScore) || 20);

    const pool = grades.filter(
      (g) =>
        (!simSubjectId || g.subjectId === simSubjectId) &&
        (periodFilter === 'ALL' || g.period === periodFilter)
    );

    let currentSum = 0;
    let currentWeight = 0;
    pool.forEach((g) => {
      const subCoeff = simSubjectId ? 1 : subjectMap.get(g.subjectId)?.coefficient || 1;
      const w = (g.coefficient || 1) * subCoeff;
      currentSum += toOutOf20(g.score, g.maxScore) * w;
      currentWeight += w;
    });

    const currentAvg = currentWeight > 0 ? currentSum / currentWeight : null;
    const effectiveNextW = simSubjectId
      ? nextCoeff
      : nextCoeff * (subjects[0]?.coefficient || 1);

    const needed20 =
      currentWeight === 0
        ? target
        : (target * (currentWeight + effectiveNextW) - currentSum) / effectiveNextW;
    const neededOnScale = (needed20 / 20) * nextMax;
    const maxPossibleWith20 =
      (currentSum + 20 * effectiveNextW) / (currentWeight + effectiveNextW);

    return {
      currentAvg,
      count: pool.length,
      target,
      nextMax,
      needed20,
      neededOnScale,
      maxPossibleWith20,
    };
  }, [grades, simSubjectId, simTargetAvg, simNextCoeff, simNextMaxScore, periodFilter, subjectMap, subjects]);

  const quickCalcAvg = useMemo(() => {
    let sum = 0;
    let totalW = 0;
    quickRows.forEach((r) => {
      const s = Number(r.score);
      const m = Math.max(1, Number(r.max) || 20);
      const c = Math.max(0.1, Number(r.coeff) || 1);
      if (!Number.isNaN(s)) {
        sum += (s / m) * 20 * c;
        totalW += c;
      }
    });
    return totalW > 0 ? sum / totalW : null;
  }, [quickRows]);

  const multiScenarioMetrics = useMemo(() => {
    const baseAvg = globalMetrics.globalWeighted ?? 12;
    const baseCoeffSum = subjects.reduce((a, s) => a + (s.coefficient || 1), 0) || 4;
    const nextW = Math.max(1, Number(simNextCoeff) || 2);
    const project = (val: string) => {
      const num = Math.max(0, Math.min(20, Number(val) || 0));
      return (baseAvg * baseCoeffSum + num * nextW) / (baseCoeffSum + nextW);
    };
    const mentionFor = (score: number) =>
      score >= 16
        ? 'Très Bien'
        : score >= 14
        ? 'Bien'
        : score >= 12
        ? 'Assez Bien'
        : score >= 10
        ? 'Validé'
        : 'Sous la moyenne';
    const prudent = project(scenarioPrudent);
    const realistic = project(scenarioRealistic);
    const optimistic = project(scenarioOptimistic);
    return {
      prudent: { val: prudent, mention: mentionFor(prudent) },
      realistic: { val: realistic, mention: mentionFor(realistic) },
      optimistic: { val: optimistic, mention: mentionFor(optimistic) },
    };
  }, [globalMetrics.globalWeighted, subjects, simNextCoeff, scenarioPrudent, scenarioRealistic, scenarioOptimistic]);

  const weakSubjectsAnalysis = useMemo(() => {
    return subjectStats
      .filter((s) => s.avg !== null)
      .sort((a, b) => (a.gap ?? 0) - (b.gap ?? 0))
      .slice(0, 3);
  }, [subjectStats]);

  const openGradeModal = (grade?: GradeEntry) => {
    if (grade) {
      setEditingGrade(grade);
      setGradeSubjectId(grade.subjectId);
      setGradeTitle(grade.title);
      setGradeAssessmentType(grade.assessmentType || 'DS');
      setGradeSpecialTag(ext.gradeTags[grade.id] || '');
      setGradeExempt(exemptSet.has(grade.id));
      setGradeScore(String(grade.score));
      setGradeMaxScore(String(grade.maxScore));
      setGradeCoeff(String(grade.coefficient));
      setGradePeriod(grade.period);
      setGradeDate(grade.date || new Date().toISOString().slice(0, 10));
      setGradeNotes(grade.notes || '');
    } else {
      setEditingGrade(null);
      setGradeSubjectId(selectedSubjectFilter || subjects[0]?.id || '');
      setGradeTitle('');
      setGradeAssessmentType('DS');
      setGradeSpecialTag('');
      setGradeExempt(false);
      setGradeScore('15');
      setGradeMaxScore('20');
      setGradeCoeff('1');
      setGradePeriod(periodFilter !== 'ALL' ? periodFilter : 'Semestre 1');
      setGradeDate(new Date().toISOString().slice(0, 10));
      setGradeNotes('');
    }
    setGradeModalOpen(true);
  };

  const handleSaveGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gradeSubjectId || !gradeTitle.trim()) return;
    const payload = {
      subjectId: gradeSubjectId,
      title: gradeTitle.trim(),
      assessmentType: gradeAssessmentType,
      score: Number(gradeScore) || 0,
      maxScore: Math.max(1, Number(gradeMaxScore) || 20),
      coefficient: Math.max(0.1, Number(gradeCoeff) || 1),
      period: gradePeriod.trim() || 'Semestre 1',
      date: gradeDate || new Date().toISOString().slice(0, 10),
      notes: gradeNotes.trim() || null,
    };
    let targetGradeId = editingGrade?.id || '';
    if (editingGrade) {
      await dbService.updateGrade(profile.userId, editingGrade.id, payload);
      notify('Note mise à jour.');
    } else {
      const createdId = await dbService.createGrade(profile, payload);
      if (createdId) targetGradeId = createdId;
      notify('Note enregistrée (+5 XP).');
    }
    if (targetGradeId) {
      updateExt((prev) => ({
        ...prev,
        gradeTags: {
          ...prev.gradeTags,
          [targetGradeId]: gradeSpecialTag,
        },
        exemptGradeIds: gradeExempt
          ? Array.from(new Set([...prev.exemptGradeIds, targetGradeId]))
          : prev.exemptGradeIds.filter((id) => id !== targetGradeId),
      }));
    }
    setGradeModalOpen(false);
  };

  const openSubjectModal = (sub?: Subject) => {
    if (sub) {
      setEditingSubject(sub);
      setSubName(sub.name);
      setSubCoeff(String(sub.coefficient ?? 1));
      setSubTarget(String(sub.targetAverage ?? 15));
      setSubGoalHours(String(sub.weeklyGoalHours ?? 4));
      setSubColor(sub.color || SOBER_COLORS[0]);
    } else {
      setEditingSubject(null);
      setSubName('');
      setSubCoeff('2');
      setSubTarget('15');
      setSubGoalHours('4');
      setSubColor(SOBER_COLORS[0]);
    }
    setSubjectModalOpen(true);
  };

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subName.trim()) return;
    const data = {
      name: subName.trim(),
      coefficient: Number(subCoeff) || 1,
      targetAverage: Number(subTarget) || 15,
      weeklyGoalHours: Number(subGoalHours) || 4,
      color: subColor,
    };
    if (editingSubject) {
      await dbService.updateSubject(profile.userId, editingSubject.id, data);
      notify(`Matière mise à jour : ${data.name}`);
    } else {
      const createdId = await dbService.createSubject(profile.userId, data);
      if (createdId && !gradeSubjectId) setGradeSubjectId(createdId);
      notify(`Matière créée : ${data.name}`);
    }
    setSubjectModalOpen(false);
  };

  const handleExportGradesCsv = () => {
    if (sortedFilteredGrades.length === 0) return;
    const escapeCsv = (val: string | number) => {
      const str = String(val ?? '').replace(/"/g, '""');
      return `"${str}"`;
    };
    const header = ['Date', 'Matière', 'Type', 'Intitulé', 'Période', 'Note', 'Barème', 'Note /20', 'Coefficient', 'Remarques'];
    const rows = sortedFilteredGrades.map((g) => {
      const subName = subjectMap.get(g.subjectId)?.name || 'Matière supprimée';
      const val20 = toOutOf20(g.score, g.maxScore).toFixed(2).replace('.', ',');
      return [
        escapeCsv(g.date || ''),
        escapeCsv(subName),
        escapeCsv(g.assessmentType || 'DS'),
        escapeCsv(g.title),
        escapeCsv(g.period),
        escapeCsv(String(g.score).replace('.', ',')),
        escapeCsv(g.maxScore),
        escapeCsv(val20),
        escapeCsv(String(g.coefficient).replace('.', ',')),
        escapeCsv(g.notes || ''),
      ].join(';');
    });
    const csv = `\uFEFF${header.map(escapeCsv).join(';')}\n${rows.join('\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `evo-study-notes-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Relevé exporté en CSV.');
  };

  return (
    <div className="space-y-8">
      {feedback && (
        <div className="px-4 py-2.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <Check size={14} /> {feedback}
        </div>
      )}

      {/* Editorial Header & Filters */}
      <header className="pb-5 border-b border-[var(--border)] flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text)]">
            Notes & Progression
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Moyennes pondérées, suivi des objectifs par matière et simulateur de prochain contrôle
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value)}
            className="px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)]"
          >
            <option value="ALL">Toutes les périodes</option>
            {periods.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            value={selectedSubjectFilter}
            onChange={(e) => onSubjectFilterChange(e.target.value)}
            className="px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)]"
          >
            <option value="">Toutes les matières</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)]"
          >
            <option value="ALL">Tous types</option>
            {ASSESSMENT_TYPES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.id}
              </option>
            ))}
            <option value="ORAL">Oral</option>
            <option value="MOCK_EXAM">Examen blanc</option>
          </select>

          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            title="Date de début"
            aria-label="Date de début"
            className="px-2 py-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] font-mono text-xs text-[var(--text)]"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            title="Date de fin"
            aria-label="Date de fin"
            className="px-2 py-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] font-mono text-xs text-[var(--text)]"
          />

          <button
            type="button"
            onClick={handleExportGradesCsv}
            disabled={sortedFilteredGrades.length === 0}
            className="px-2.5 py-1.5 rounded-md text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--bg-hover)] disabled:opacity-45 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Download size={13} /> CSV
          </button>

          <button
            type="button"
            onClick={() => openSubjectModal()}
            className="px-2.5 py-1.5 rounded-md text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            + Matière
          </button>

          <button
            type="button"
            onClick={() => (subjects.length === 0 ? openSubjectModal() : openGradeModal())}
            className="px-3.5 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus size={14} /> Ajouter une note
          </button>
        </div>
      </header>

      {/* Unified 4-KPI Hairline Strip */}
      <section
        aria-label="Synthèse des notes"
        className="rounded-lg border border-[var(--border)] bg-[var(--surface)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 lg:divide-x divide-[var(--border)]"
      >
        <div className="px-5 py-4">
          <p className="text-xs text-[var(--text-muted)]">Moyenne générale pondérée</p>
          <p className="mt-1.5 tabular-nums text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text)]">
            {formatScore20(globalMetrics.globalWeighted)}
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
            Simple : {formatScore20(globalMetrics.globalSimple)}
          </p>
        </div>

        <div className="px-5 py-4">
          <p className="text-xs text-[var(--text-muted)]">Écart vs objectif global</p>
          {globalMetrics.globalWeighted !== null && globalMetrics.globalTarget !== null ? (
            <>
              <p
                className={`mt-1.5 tabular-nums text-xl sm:text-2xl font-semibold tracking-tight ${
                  globalMetrics.globalWeighted >= globalMetrics.globalTarget
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {globalMetrics.globalWeighted - globalMetrics.globalTarget >= 0 ? '+' : ''}
                {(globalMetrics.globalWeighted - globalMetrics.globalTarget).toFixed(2).replace('.', ',')} pt
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
                Objectif pondéré : {formatScore20(globalMetrics.globalTarget)}
              </p>
            </>
          ) : (
            <>
              <p className="mt-1.5 tabular-nums text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text)]">—</p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">Ajoutez une première note</p>
            </>
          )}
        </div>

        <div className="px-5 py-4">
          <p className="text-xs text-[var(--text-muted)]">Tendance récente</p>
          {globalMetrics.trendDelta !== null ? (
            <div className="mt-1.5 flex items-center gap-2">
              {globalMetrics.trendDelta > 0.05 ? (
                <TrendingUp size={18} className="text-emerald-600 dark:text-emerald-400" />
              ) : globalMetrics.trendDelta < -0.05 ? (
                <TrendingDown size={18} className="text-red-600 dark:text-red-400" />
              ) : (
                <Minus size={18} className="text-[var(--text-muted)]" />
              )}
              <span className="tabular-nums text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text)]">
                {globalMetrics.trendDelta >= 0 ? '+' : ''}
                {globalMetrics.trendDelta.toFixed(2).replace('.', ',')}
              </span>
            </div>
          ) : (
            <p className="mt-1.5 tabular-nums text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text)]">—</p>
          )}
          <p className="mt-1 text-xs text-[var(--text-muted)]">Variation sur la dernière note</p>
        </div>

        <div className="px-5 py-4">
          <p className="text-xs text-[var(--text-muted)]">Évaluations & Étendue</p>
          <p className="mt-1.5 tabular-nums text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text)]">
            {globalMetrics.count}
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
            {globalMetrics.min20 !== null && globalMetrics.max20 !== null && globalMetrics.spread20 !== null
              ? `Min ${globalMetrics.min20.toFixed(1)} · Max ${globalMetrics.max20.toFixed(1)} · Écart ${globalMetrics.spread20.toFixed(1)}`
              : `${subjects.length} matière${subjects.length > 1 ? 's' : ''} suivie${subjects.length > 1 ? 's' : ''}`}
          </p>
        </div>
      </section>

      {/* Empty state if no subjects */}
      {subjects.length === 0 ? (
        <section className="p-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-center space-y-3">
          <p className="text-sm font-semibold text-[var(--text)]">
            Commencez par créer une matière
          </p>
          <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
            Définissez vos matières avec leur coefficient et votre objectif de moyenne (/20) pour enregistrer vos notes et suivre votre progression.
          </p>
          <button
            type="button"
            onClick={() => openSubjectModal()}
            className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus size={14} /> Créer ma première matière
          </button>
        </section>
      ) : (
        <>
          {/* Per-Subject Breakdown Cards */}
          <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-sm font-semibold text-[var(--text)]">
                  Moyennes & Objectifs par matière
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Cliquez sur une matière pour filtrer les graphiques et le relevé
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {subjectStats.map(({ subject, count, avg, min20, max20, spread20, gap, weightedSum, weightTotal, isEliminatory, isBelowPass }) => {
                const isSelected = selectedSubjectFilter === subject.id;
                const progressPct = avg !== null ? Math.min(100, Math.round((avg / 20) * 100)) : 0;
                const isInlineSim = inlineSimSubjectId === subject.id;
                const simScoreNum = Math.max(0, Math.min(20, Number(inlineSimScore) || 0));
                const simCoeffNum = Math.max(0.5, Number(inlineSimCoeff) || 1);
                const simulatedAvg =
                  (weightedSum + simScoreNum * simCoeffNum) / (weightTotal + simCoeffNum);
                return (
                  <div
                    key={subject.id}
                    onClick={() => onSubjectFilterChange(isSelected ? '' : subject.id)}
                    className={`p-4 rounded-md border transition-colors cursor-pointer space-y-2.5 ${
                      isSelected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : isEliminatory
                        ? 'border-red-300 dark:border-red-900 bg-red-50/30 dark:bg-red-950/20'
                        : 'border-[var(--border)] hover:bg-[var(--surface-muted)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: subject.color }} />
                        <span className="text-sm font-semibold text-[var(--text)] truncate">
                          {subject.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                        {(isEliminatory || isBelowPass) && (
                          <span
                            title={
                              isEliminatory
                                ? `Sous le seuil éliminatoire (${custom.gradingRules.eliminatoryScore}/20)`
                                : `Sous le seuil de validation (${custom.gradingRules.minPassingScore}/20)`
                            }
                            className="text-amber-600 dark:text-amber-400 mr-1"
                          >
                            <AlertTriangle size={13} />
                          </span>
                        )}
                        <span className="font-mono tabular-nums text-[11px] text-[var(--text-muted)] mr-1">
                          Coeff. {subject.coefficient}
                        </span>
                        <button
                          type="button"
                          onClick={() => setInlineSimSubjectId(isInlineSim ? null : subject.id)}
                          title="Simuler une note rapide"
                          className="px-1.5 py-0.5 rounded border border-[var(--border)] text-[10px] text-[var(--text-secondary)] hover:text-[var(--text)] cursor-pointer"
                        >
                          Simuler
                        </button>
                        <button
                          type="button"
                          onClick={() => openSubjectModal(subject)}
                          aria-label="Modifier la matière"
                          className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                        >
                          <Edit3 size={13} />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-baseline justify-between">
                      <span className="font-mono tabular-nums text-lg font-bold text-[var(--text)]">
                        {formatScore20(avg)}
                      </span>
                      <span
                        className={`font-mono tabular-nums text-xs font-medium ${
                          gap === null
                            ? 'text-[var(--text-muted)]'
                            : gap >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {gap === null
                          ? `Obj. ${subject.targetAverage}/20`
                          : `${gap >= 0 ? '+' : ''}${gap.toFixed(2)} vs obj. ${subject.targetAverage}`}
                      </span>
                    </div>

                    <div className="h-1.5 w-full rounded-full bg-[var(--surface-muted)] overflow-hidden">
                      <div
                        className="h-full transition-all"
                        style={{ width: `${progressPct}%`, backgroundColor: subject.color }}
                      />
                    </div>

                    <p className="text-[11px] text-[var(--text-muted)] font-mono tabular-nums">
                      {count} note{count > 1 ? 's' : ''}
                      {min20 !== null && max20 !== null && spread20 !== null
                        ? ` · Min ${min20.toFixed(1)} · Max ${max20.toFixed(1)} · Écart ${spread20.toFixed(1)}`
                        : ' enregistrée'}
                    </p>

                    {isInlineSim && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="pt-2 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={0}
                            max={20}
                            step={0.5}
                            value={inlineSimScore}
                            onChange={(e) => setInlineSimScore(e.target.value)}
                            className="w-14 px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--bg)] font-mono text-[var(--text)]"
                          />
                          <span className="text-[var(--text-muted)]">/20 · coeff</span>
                          <input
                            type="number"
                            min={0.5}
                            max={10}
                            step={0.5}
                            value={inlineSimCoeff}
                            onChange={(e) => setInlineSimCoeff(e.target.value)}
                            className="w-12 px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--bg)] font-mono text-[var(--text)]"
                          />
                        </div>
                        <span className="font-mono font-semibold text-[var(--accent-ink)]">
                          → {simulatedAvg.toFixed(2).replace('.', ',')} / 20
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Per-Period Targets & Semester Comparison + Archiving (#30) */}
          {periodComparison.length > 0 && (() => {
            const archivedPeriodSet = new Set(ext.archivedPeriods);
            const archivedCount = periodComparison.filter((p) => archivedPeriodSet.has(p.period)).length;
            const visiblePeriods = showArchivedPeriods
              ? periodComparison
              : periodComparison.filter((p) => !archivedPeriodSet.has(p.period));
            return (
            <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-semibold text-[var(--text)]">
                    Comparaison par période & Objectifs (/20)
                  </h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    Définissez une moyenne cible spécifique ou archivez les périodes clôturées
                  </p>
                </div>
                {archivedCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowArchivedPeriods((v) => !v)}
                    className="px-2.5 py-1 rounded border border-[var(--border)] bg-[var(--bg)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text)] cursor-pointer"
                  >
                    {showArchivedPeriods
                      ? `Masquer archivées (${archivedCount})`
                      : `Voir archivées (${archivedCount})`}
                  </button>
                )}
              </div>
              {visiblePeriods.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  Toutes les périodes actuelles sont archivées.
                </p>
              ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {visiblePeriods.map((item) => {
                  const delta = item.avg !== null ? item.avg - item.target : null;
                  const isArchived = archivedPeriodSet.has(item.period);
                  return (
                    <div
                      key={item.period}
                      className="p-3.5 rounded-md border border-[var(--border)] bg-[var(--bg)] space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[var(--text)] truncate">{item.period}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="tabular-nums text-[11px] text-[var(--text-muted)]">
                            {item.count} note{item.count > 1 ? 's' : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateExt((prev) => ({
                                ...prev,
                                archivedPeriods: isArchived
                                  ? prev.archivedPeriods.filter((p) => p !== item.period)
                                  : [...prev.archivedPeriods, item.period],
                              }))
                            }
                            className="text-[10px] text-[var(--accent)] hover:underline cursor-pointer"
                          >
                            {isArchived ? 'Restaurer' : 'Archiver'}
                          </button>
                        </div>
                      </div>
                      <div className="flex items-baseline justify-between">
                        <span className="font-mono tabular-nums text-base font-bold text-[var(--text)]">
                          {formatScore20(item.avg)}
                        </span>
                        {delta !== null && (
                          <span
                            className={`font-mono tabular-nums text-[11px] font-medium ${
                              delta >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {delta >= 0 ? '+' : ''}
                            {delta.toFixed(2)}
                          </span>
                        )}
                      </div>
                      <label className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                        <span>Objectif période</span>
                        <input
                          type="number"
                          min={0}
                          max={20}
                          step={0.5}
                          value={ext.periodTargets[item.period] ?? 14}
                          onChange={(e) => {
                            const val = Math.max(0, Math.min(20, Number(e.target.value) || 0));
                            updateExt((prev) => ({
                              ...prev,
                              periodTargets: { ...prev.periodTargets, [item.period]: val },
                            }));
                          }}
                          className="w-16 px-2 py-0.5 rounded border border-[var(--border)] bg-[var(--surface)] font-mono tabular-nums text-[var(--text)] text-right"
                        />
                      </label>
                    </div>
                  );
                })}
              </div>
              )}
            </section>
            );
          })()}

          {/* Charts & Grade Simulator */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Evolution LineChart */}
            <section className="lg:col-span-6 p-6 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-[var(--text)]">Évolution des notes (/20)</h3>
                <span className="text-xs text-[var(--text-muted)] font-mono tabular-nums">
                  {evolutionChartData.length} point{evolutionChartData.length > 1 ? 's' : ''}
                </span>
              </div>
              {evolutionChartData.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-xs text-[var(--text-muted)] border border-dashed border-[var(--border)] rounded-md">
                  Ajoutez au moins une note pour tracer votre courbe de progression.
                </div>
              ) : (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={evolutionChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#9C958B" opacity={0.22} vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#7A746C' }} axisLine={false} tickLine={false} />
                      <YAxis domain={[0, 20]} tick={{ fontSize: 11, fill: '#7A746C' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '6px',
                          border: '1px solid var(--border)',
                          backgroundColor: 'var(--surface)',
                          color: 'var(--text)',
                          fontSize: '12px',
                        }}
                        formatter={(value: number) => [`${value} / 20`, 'Note']}
                      />
                      <Line
                        type="monotone"
                        dataKey="note20"
                        stroke="#C96442"
                        strokeWidth={2}
                        dot={{ r: 3.5, fill: '#C96442' }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            {/* Subject Averages vs Target BarChart */}
            <section className="lg:col-span-6 p-6 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-[var(--text)]">Moyennes par matière vs Objectifs</h3>
              </div>
              {subjectComparisonData.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-xs text-[var(--text-muted)] border border-dashed border-[var(--border)] rounded-md">
                  Aucune donnée de matière à comparer.
                </div>
              ) : (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={subjectComparisonData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#9C958B" opacity={0.22} vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#7A746C' }} axisLine={false} tickLine={false} />
                      <YAxis domain={[0, 20]} tick={{ fontSize: 11, fill: '#7A746C' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '6px',
                          border: '1px solid var(--border)',
                          backgroundColor: 'var(--surface)',
                          color: 'var(--text)',
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Bar dataKey="moyenne" name="Moyenne actuelle" fill="#C96442" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="objectif" name="Objectif" fill="#D6D1C7" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>
          </div>

          {/* FREE Ad-Hoc Quick Average Calculator (accessible to all plans) */}
          <section className="p-6 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
              <div>
                <h3 className="font-display text-sm font-semibold text-[var(--text)]">
                  Calculateur de moyenne rapide (sans enregistrer)
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Testez rapidement une moyenne pondérée à la volée, sans l’enregistrer dans vos relevés
                </p>
              </div>
              <span className="font-mono tabular-nums text-lg font-bold text-[var(--accent-ink)]">
                {quickCalcAvg !== null ? `${quickCalcAvg.toFixed(2).replace('.', ',')} / 20` : '—'}
              </span>
            </div>

            <div className="space-y-2">
              {quickRows.map((row) => (
                <div key={row.id} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    value={row.label}
                    onChange={(e) =>
                      setQuickRows((prev) =>
                        prev.map((r) => (r.id === row.id ? { ...r, label: e.target.value } : r))
                      )
                    }
                    className="col-span-5 px-2.5 py-1.5 rounded border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
                  />
                  <input
                    type="number"
                    step="0.25"
                    min={0}
                    value={row.score}
                    onChange={(e) =>
                      setQuickRows((prev) =>
                        prev.map((r) => (r.id === row.id ? { ...r, score: e.target.value } : r))
                      )
                    }
                    placeholder="Note"
                    className="col-span-2 px-2 py-1.5 rounded border border-[var(--border)] bg-[var(--bg)] font-mono text-xs text-[var(--text)]"
                  />
                  <input
                    type="number"
                    min={1}
                    value={row.max}
                    onChange={(e) =>
                      setQuickRows((prev) =>
                        prev.map((r) => (r.id === row.id ? { ...r, max: e.target.value } : r))
                      )
                    }
                    placeholder="/20"
                    className="col-span-2 px-2 py-1.5 rounded border border-[var(--border)] bg-[var(--bg)] font-mono text-xs text-[var(--text)]"
                  />
                  <input
                    type="number"
                    step="0.5"
                    min={0.1}
                    value={row.coeff}
                    onChange={(e) =>
                      setQuickRows((prev) =>
                        prev.map((r) => (r.id === row.id ? { ...r, coeff: e.target.value } : r))
                      )
                    }
                    placeholder="Coeff"
                    className="col-span-2 px-2 py-1.5 rounded border border-[var(--border)] bg-[var(--bg)] font-mono text-xs text-[var(--text)]"
                  />
                  <button
                    type="button"
                    disabled={quickRows.length <= 1}
                    onClick={() => setQuickRows((prev) => prev.filter((r) => r.id !== row.id))}
                    className="col-span-1 text-[var(--text-muted)] hover:text-red-600 disabled:opacity-30 cursor-pointer flex justify-center"
                    aria-label="Retirer ligne"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() =>
                setQuickRows((p) => [
                  ...p,
                  { id: `q-${Date.now()}`, label: `Épreuve ${p.length + 1}`, score: '12', max: '20', coeff: '1' },
                ])
              }
              className="px-3 py-1.5 rounded border border-[var(--border)] text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-muted)] inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus size={12} /> Ajouter une ligne
            </button>
          </section>

          {/* #9, #10, #11: Next-Grade Simulator, Multi-Scenario Mention & Weak Points */}
            <div className="space-y-6">
              {/* #11 Next Control Simulator */}
              <section className="p-6 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
                  <div className="flex items-center gap-2.5">
                    <Calculator size={17} className="text-[var(--accent)]" />
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-display text-sm font-semibold text-[var(--text)]">
                          Simulateur « Objectif prochain contrôle »
                        </h3>
                      </div>
                      <p className="text-xs text-[var(--text-muted)]">
                        Calculez la note exacte à obtenir au prochain devoir pour atteindre votre moyenne cible
                      </p>
                    </div>
                  </div>
                  <span className="font-mono tabular-nums text-xs text-[var(--text-muted)]">
                    Moyenne actuelle : {formatScore20(simulatorResult.currentAvg)}
                  </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                  <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                        Matière ciblée
                      </label>
                      <select
                        value={simSubjectId}
                        onChange={(e) => setSimSubjectId(e.target.value)}
                        className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
                      >
                        <option value="">Moyenne générale (toutes matières)</option>
                        {subjects.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                        Moyenne visée (/20)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        step={0.25}
                        value={simTargetAvg}
                        onChange={(e) => setSimTargetAvg(e.target.value)}
                        className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono tabular-nums text-xs text-[var(--text)]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                        Coefficient du prochain contrôle
                      </label>
                      <input
                        type="number"
                        min={0.5}
                        max={20}
                        step={0.5}
                        value={simNextCoeff}
                        onChange={(e) => setSimNextCoeff(e.target.value)}
                        className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono tabular-nums text-xs text-[var(--text)]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                        Barème du contrôle
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={100}
                        step={1}
                        value={simNextMaxScore}
                        onChange={(e) => setSimNextMaxScore(e.target.value)}
                        className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono tabular-nums text-xs text-[var(--text)]"
                      />
                    </div>
                  </div>

                  <div className="lg:col-span-5 p-5 rounded-md border border-[var(--border)] bg-[var(--surface-muted)] space-y-2">
                    <p className="text-xs font-medium text-[var(--text-muted)]">
                      Note requise au prochain contrôle
                    </p>
                    {simulatorResult.needed20 <= 0 ? (
                      <>
                        <p className="font-mono tabular-nums text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                          Objectif déjà acquis
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">
                          Même avec 0 / {simulatorResult.nextMax}, votre moyenne reste au-dessus de{' '}
                          {simulatorResult.target.toFixed(2).replace('.', ',')} / 20.
                        </p>
                      </>
                    ) : simulatorResult.needed20 > 20 ? (
                      <>
                        <p className="font-mono tabular-nums text-2xl font-bold text-amber-600 dark:text-amber-400">
                          {simulatorResult.needed20.toFixed(2).replace('.', ',')} / 20
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">
                          Cet objectif dépasse 20/20 sur un seul contrôle. Avec un 20/{simulatorResult.nextMax}, votre
                          moyenne atteindra{' '}
                          <span className="font-mono font-semibold text-[var(--text)]">
                            {simulatorResult.maxPossibleWith20.toFixed(2).replace('.', ',')} / 20
                          </span>
                          .
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="font-mono tabular-nums text-2xl font-bold text-[var(--accent-ink)]">
                          {simulatorResult.neededOnScale.toFixed(2).replace('.', ',')} / {simulatorResult.nextMax}
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">
                          Équivalent à{' '}
                          <span className="font-mono font-semibold text-[var(--text)]">
                            {simulatorResult.needed20.toFixed(2).replace('.', ',')} / 20
                          </span>{' '}
                          (coeff. {simNextCoeff}) pour atteindre {simulatorResult.target.toFixed(2).replace('.', ',')} / 20.
                        </p>
                      </>
                    )}
                  </div>
                </div>
              </section>

              {/* #9 & #10 Multi-Scenario + Weakness Analysis */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
                  <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                    <h3 className="font-display text-sm font-semibold text-[var(--text)]">Simulateur Multi-Scénarios & Mention</h3>
                    <PremiumBadge />
                  </div>
                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div>
                      <label className="block text-[11px] text-[var(--text-muted)] mb-1">Prudent (/20)</label>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        max={20}
                        value={scenarioPrudent}
                        onChange={(e) => setScenarioPrudent(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded border border-[var(--border)] bg-[var(--bg)] font-mono text-[var(--text)]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[var(--text-muted)] mb-1">Réaliste (/20)</label>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        max={20}
                        value={scenarioRealistic}
                        onChange={(e) => setScenarioRealistic(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded border border-[var(--border)] bg-[var(--bg)] font-mono text-[var(--text)]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[var(--text-muted)] mb-1">Optimiste (/20)</label>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        max={20}
                        value={scenarioOptimistic}
                        onChange={(e) => setScenarioOptimistic(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded border border-[var(--border)] bg-[var(--bg)] font-mono text-[var(--text)]"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-3 text-xs">
                    {[
                      { label: 'Prudent', item: multiScenarioMetrics.prudent },
                      { label: 'Réaliste', item: multiScenarioMetrics.realistic },
                      { label: 'Optimiste', item: multiScenarioMetrics.optimistic },
                    ].map((s) => (
                      <div key={s.label} className="p-3 rounded border border-[var(--border)] bg-[var(--surface-muted)]">
                        <p className="text-[11px] text-[var(--text-muted)]">{s.label}</p>
                        <p className="font-mono tabular-nums text-base font-bold mt-0.5 text-[var(--text)]">
                          {s.item.val.toFixed(2)}/20
                        </p>
                        <p className="text-[11px] text-[var(--accent-ink)] font-medium">
                          {s.item.mention}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
                  <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                    <h3 className="font-display text-sm font-semibold text-[var(--text)]">Points faibles prioritaires & impact</h3>
                    <PremiumBadge />
                  </div>
                  {weakSubjectsAnalysis.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">Enregistrez des notes dans vos matières pour afficher l’analyse.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {weakSubjectsAnalysis.map((w) => (
                        <div
                          key={w.subject.id}
                          className="p-3 rounded border border-[var(--border)] flex items-center justify-between text-xs"
                        >
                          <div>
                            <p className="font-semibold text-[var(--text)]">{w.subject.name}</p>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              Coeff. {w.subject.coefficient} · Objectif {w.subject.targetAverage}/20
                            </p>
                          </div>
                          <div className="text-right font-mono tabular-nums">
                            <p className="font-bold text-[var(--text)]">{formatScore20(w.avg)}</p>
                            <p className={(w.gap ?? 0) < 0 ? 'text-amber-600' : 'text-emerald-600'}>
                              {(w.gap ?? 0) >= 0 ? '+' : ''}
                              {(w.gap ?? 0).toFixed(2)} pt
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>

          {/* Grades History Table */}
          <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--border)] flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[var(--text)]">
                Relevé détaillé des notes ({sortedFilteredGrades.length})
              </h3>
              <button
                type="button"
                onClick={() => openGradeModal()}
                className="text-xs font-semibold text-[var(--accent-ink)] hover:underline cursor-pointer"
              >
                + Ajouter une note
              </button>
            </div>

            {sortedFilteredGrades.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm font-medium text-[var(--text)]">
                  Aucune note enregistrée pour ce filtre.
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Enregistrez vos DS, interrogations et DM pour suivre automatiquement vos moyennes.
                </p>
                <button
                  type="button"
                  onClick={() => openGradeModal()}
                  className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white cursor-pointer"
                >
                  Saisir une première note
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[700px]">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-xs font-medium text-[var(--text-muted)]">
                      <th className="py-3 px-5">
                        <button
                          type="button"
                          onClick={() => toggleSort('date')}
                          className={`inline-flex items-center gap-1 cursor-pointer hover:text-[var(--text)] ${
                            sortField === 'date' ? 'text-[var(--accent-ink)] font-semibold' : ''
                          }`}
                        >
                          Date <ArrowUpDown size={12} />
                        </button>
                      </th>
                      <th className="py-3 px-5">
                        <button
                          type="button"
                          onClick={() => toggleSort('subject')}
                          className={`inline-flex items-center gap-1 cursor-pointer hover:text-[var(--text)] ${
                            sortField === 'subject' ? 'text-[var(--accent-ink)] font-semibold' : ''
                          }`}
                        >
                          Matière <ArrowUpDown size={12} />
                        </button>
                      </th>
                      <th className="py-3 px-5">Évaluation</th>
                      <th className="py-3 px-5">Période</th>
                      <th className="py-3 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => toggleSort('score20')}
                          className={`inline-flex items-center gap-1 cursor-pointer hover:text-[var(--text)] ${
                            sortField === 'score20' ? 'text-[var(--accent-ink)] font-semibold' : ''
                          }`}
                        >
                          Note <ArrowUpDown size={12} />
                        </button>
                      </th>
                      <th className="py-3 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => toggleSort('coefficient')}
                          className={`inline-flex items-center gap-1 cursor-pointer hover:text-[var(--text)] ${
                            sortField === 'coefficient' ? 'text-[var(--accent-ink)] font-semibold' : ''
                          }`}
                        >
                          Coeff. <ArrowUpDown size={12} />
                        </button>
                      </th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)] text-xs">
                    {sortedFilteredGrades.map((g) => {
                      const sub = subjectMap.get(g.subjectId);
                      const val20 = toOutOf20(g.score, g.maxScore);
                      const isExempt = exemptSet.has(g.id);
                      const specialTag = ext.gradeTags[g.id] || '';
                      return (
                        <tr key={g.id} className={`hover:bg-[var(--surface-muted)] ${isExempt ? 'opacity-65' : ''}`}>
                          <td className="py-3 px-5 font-mono tabular-nums text-[var(--text-muted)] whitespace-nowrap">
                            {g.date || '—'}
                          </td>
                          <td className="py-3 px-5">
                            <span className="inline-flex items-center gap-2 font-medium text-[var(--text)]">
                              <span
                                className="w-2 h-2 rounded-sm shrink-0"
                                style={{ backgroundColor: sub?.color || '#C96442' }}
                              />
                              {sub?.name || 'Matière supprimée'}
                            </span>
                          </td>
                          <td className="py-3 px-5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--surface-muted)] text-[var(--text-muted)]">
                                {g.assessmentType || 'DS'}
                              </span>
                              {specialTag === 'ORAL' && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded border border-[var(--border)] text-[var(--text-secondary)]">
                                  Oral
                                </span>
                              )}
                              {specialTag === 'MOCK_EXAM' && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded border border-[var(--accent-border)] text-[var(--accent-ink)]">
                                  Examen blanc
                                </span>
                              )}
                              {isExempt && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded border border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300">
                                  Dispensé
                                </span>
                              )}
                              <p className="font-medium text-[var(--text)]">{g.title}</p>
                            </div>
                            {g.notes && <p className="text-[11px] text-[var(--text-muted)]">{g.notes}</p>}
                          </td>
                          <td className="py-3 px-5 text-[var(--text-muted)]">{g.period}</td>
                          <td className="py-3 px-5 text-right font-mono tabular-nums whitespace-nowrap">
                            <span className={`font-semibold ${isExempt ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text)]'}`}>
                              {g.score} / {g.maxScore}
                            </span>
                            {g.maxScore !== 20 && (
                              <span className="block text-[11px] text-[var(--text-muted)]">
                                ({val20.toFixed(2)} / 20)
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-5 text-right font-mono tabular-nums text-[var(--text-muted)]">
                            {g.coefficient}
                          </td>
                          <td className="py-3 px-5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => toggleGradeExempt(g.id)}
                              title={isExempt ? 'Réintégrer dans les moyennes' : 'Exclure des moyennes (Dispensé / Absent)'}
                              className="px-2 py-0.5 rounded border border-[var(--border)] text-[10px] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer mr-1.5"
                            >
                              {isExempt ? 'Compter' : 'Dispenser'}
                            </button>
                            <button
                              type="button"
                              onClick={() => openGradeModal(g)}
                              aria-label="Modifier la note"
                              className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer mr-1"
                            >
                              <Edit3 size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => dbService.deleteGrade(profile.userId, g)}
                              aria-label="Supprimer la note"
                              className="p-1 text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {/* Grade Modal */}
      {gradeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg bg-[var(--surface)] border border-[var(--border)] rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[var(--text)]">
                {editingGrade ? 'Modifier la note' : 'Ajouter une note de classe'}
              </h3>
              <button type="button" onClick={() => setGradeModalOpen(false)} className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveGrade} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Matière</label>
                  <select
                    required
                    value={gradeSubjectId}
                    onChange={(e) => setGradeSubjectId(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Période</label>
                  <input
                    type="text"
                    list="evo-period-presets"
                    required
                    value={gradePeriod}
                    onChange={(e) => setGradePeriod(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
                  />
                  <datalist id="evo-period-presets">
                    {PERIOD_PRESETS.map((p) => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Intitulé du contrôle / devoir</label>
                  <input
                    type="text"
                    required
                    value={gradeTitle}
                    onChange={(e) => setGradeTitle(e.target.value)}
                    placeholder="Ex. DS n°2 — Fonctions exponentielles"
                    className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Type d’épreuve</label>
                  <select
                    value={gradeAssessmentType}
                    onChange={(e) => setGradeAssessmentType(e.target.value as AssessmentType)}
                    className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
                  >
                    {ASSESSMENT_TYPES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Note obtenue</label>
                  <input
                    type="number"
                    step={0.25}
                    min={0}
                    max={Number(gradeMaxScore) || 20}
                    required
                    value={gradeScore}
                    onChange={(e) => setGradeScore(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono tabular-nums text-sm text-[var(--text)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Sur (barème)</label>
                  <input
                    type="number"
                    step={1}
                    min={1}
                    max={1000}
                    required
                    value={gradeMaxScore}
                    onChange={(e) => setGradeMaxScore(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono tabular-nums text-sm text-[var(--text)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Coefficient</label>
                  <input
                    type="number"
                    step={0.5}
                    min={0.1}
                    max={50}
                    required
                    value={gradeCoeff}
                    onChange={(e) => setGradeCoeff(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono tabular-nums text-sm text-[var(--text)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={gradeDate}
                    onChange={(e) => setGradeDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono tabular-nums text-xs text-[var(--text)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Mention / Catégorie optionnelle</label>
                  <select
                    value={gradeSpecialTag}
                    onChange={(e) => setGradeSpecialTag(e.target.value as 'ORAL' | 'MOCK_EXAM' | '')}
                    className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
                  >
                    <option value="">Standard</option>
                    <option value="ORAL">Oral / Soutenance</option>
                    <option value="MOCK_EXAM">Examen blanc / Concours</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={gradeExempt}
                  onChange={(e) => setGradeExempt(e.target.checked)}
                  className="accent-[var(--accent)]"
                />
                <span>Dispensé / Absent (exclure du calcul des moyennes)</span>
              </label>

              <div>
                <label className="block text-xs font-medium mb-1">Remarques / Points à retravailler (optionnel)</label>
                <textarea
                  rows={2}
                  value={gradeNotes}
                  onChange={(e) => setGradeNotes(e.target.value)}
                  placeholder="Ex. Bien maîtrisé la partie 1, revoir les démonstrations de la partie 2."
                  className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)] resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => setGradeModalOpen(false)}
                  className="px-3.5 py-2 rounded-md text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white cursor-pointer"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Subject Modal */}
      {subjectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" role="dialog" aria-modal="true">
          <div className="w-full max-w-md bg-[var(--surface)] border border-[var(--border)] rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[var(--text)]">
                {editingSubject ? 'Modifier la matière' : 'Nouvelle matière'}
              </h3>
              <button type="button" onClick={() => setSubjectModalOpen(false)} className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveSubject} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1">Nom de la matière</label>
                <input
                  type="text"
                  required
                  value={subName}
                  onChange={(e) => setSubName(e.target.value)}
                  placeholder="Ex. Mathématiques"
                  className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Coefficient</label>
                  <input
                    type="number"
                    min={0.5}
                    max={20}
                    step={0.5}
                    value={subCoeff}
                    onChange={(e) => setSubCoeff(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono tabular-nums text-sm text-[var(--text)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Objectif (/20)</label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    step={0.5}
                    value={subTarget}
                    onChange={(e) => setSubTarget(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono tabular-nums text-sm text-[var(--text)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Heures / sem.</label>
                  <input
                    type="number"
                    min={0.5}
                    max={100}
                    step={0.5}
                    value={subGoalHours}
                    onChange={(e) => setSubGoalHours(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono tabular-nums text-sm text-[var(--text)]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5">Repère couleur</label>
                <div className="flex items-center gap-2">
                  {SOBER_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setSubColor(c)}
                      className={`w-7 h-7 rounded-md border-2 cursor-pointer ${
                        subColor === c ? 'border-[var(--text)]' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => setSubjectModalOpen(false)}
                  className="px-3.5 py-2 rounded-md text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white cursor-pointer"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
