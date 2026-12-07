import {
  BlockedWindow,
  Flashcard,
  GeneratedScheduleResult,
  GradeEntry,
  ScheduleBlock,
  StudyTask,
  Subject,
} from '../types';
import { postAiScheduleRequest, postNoteToFlashcardsRequest } from './aiService';

function addDaysIso(baseIso: string, offsetDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  return dt.toISOString().slice(0, 10);
}

function getMondayIndex(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const jsDay = dt.getUTCDay(); // 0 Sun .. 6 Sat
  return jsDay === 0 ? 6 : jsDay - 1;
}

function formatHourMinute(hourFloat: number): string {
  const totalMin = Math.round(hourFloat * 60);
  const h = Math.floor(totalMin / 60) % 24;
  const m = totalMin % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function findAvailableSlots(
  blockedWindows: BlockedWindow[],
  targetMinutes: number
): Array<{ startHour: number; durationMinutes: number }> {
  const candidateStarts = [8.5, 10, 14.5, 16, 17.5, 19, 20.5];
  const slots: Array<{ startHour: number; durationMinutes: number }> = [];
  let remaining = targetMinutes;

  for (const start of candidateStarts) {
    if (remaining <= 0) break;
    const dur = Math.min(remaining >= 60 ? 60 : Math.max(30, remaining), remaining);
    const endHour = start + dur / 60;
    const isBlocked = blockedWindows.some(
      (w) => start < w.endHour && endHour > w.startHour
    );
    if (!isBlocked) {
      slots.push({ startHour: start, durationMinutes: dur });
      remaining -= dur;
    }
  }
  if (slots.length === 0) {
    slots.push({ startHour: 18, durationMinutes: Math.min(60, Math.max(30, targetMinutes)) });
  }
  return slots;
}

function computeSubjectDeficits(subjects: Subject[], grades: GradeEntry[]): Map<string, number> {
  const map = new Map<string, number>();
  subjects.forEach((sub) => {
    const subGrades = grades.filter((g) => g.subjectId === sub.id);
    if (subGrades.length === 0) {
      map.set(sub.id, 1);
      return;
    }
    let weighted = 0;
    let totalW = 0;
    subGrades.forEach((g) => {
      weighted += (g.score / g.maxScore) * 20 * g.coefficient;
      totalW += g.coefficient;
    });
    const avg = totalW > 0 ? weighted / totalW : sub.targetAverage;
    const deficit = Math.max(0, sub.targetAverage - avg);
    map.set(sub.id, deficit);
  });
  return map;
}

export function generateAlgorithmicSchedule(params: {
  startDate: string;
  daysCount: number;
  dailyTargetsByWeekday: number[];
  blockedWindows: BlockedWindow[];
  subjects: Subject[];
  grades: GradeEntry[];
  tasks: StudyTask[];
  dueFlashcardsCount: number;
}): GeneratedScheduleResult {
  const days = Math.max(1, Math.min(14, params.daysCount));
  const deficits = computeSubjectDeficits(params.subjects, params.grades);
  const subjectById = new Map(params.subjects.map((s) => [s.id, s]));

  const pendingTasks = params.tasks.filter((t) => t.status !== 'DONE');
  const startMs = new Date(params.startDate + 'T00:00:00Z').getTime();

  const scoredTasks = pendingTasks
    .map((task) => {
      let score = task.priority === 'HIGH' ? 50 : task.priority === 'MEDIUM' ? 28 : 12;
      if (task.type === 'EXAM') score += 35;
      else if (task.type === 'HOMEWORK') score += 18;
      if (task.dueDate) {
        const dueMs = new Date(task.dueDate + 'T00:00:00Z').getTime();
        const daysLeft = Math.max(0, Math.round((dueMs - startMs) / (24 * 60 * 60 * 1000)));
        if (daysLeft <= 2) score += 60;
        else if (daysLeft <= 5) score += 35;
        else if (daysLeft <= 10) score += 15;
      }
      if (task.subjectId) {
        const sub = subjectById.get(task.subjectId);
        const deficit = deficits.get(task.subjectId) || 0;
        score += (sub?.coefficient || 1) * 4 + deficit * 8;
      }
      return {
        task,
        score,
        remainingMinutes: Math.max(30, Math.min(240, task.estimatedMinutes || 45)),
      };
    })
    .sort((a, b) => b.score - a.score);

  const blocks: ScheduleBlock[] = [];
  let flashcardBudget = params.dueFlashcardsCount > 0 ? Math.min(90, Math.max(30, params.dueFlashcardsCount * 2)) : 0;

  for (let d = 0; d < days; d++) {
    const date = addDaysIso(params.startDate, d);
    const weekdayIdx = getMondayIndex(date);
    const targetHours = params.dailyTargetsByWeekday[weekdayIdx] ?? 2.5;
    const daySlots = findAvailableSlots(params.blockedWindows, Math.round(targetHours * 60));

    for (let sIdx = 0; sIdx < daySlots.length; sIdx++) {
      const slot = daySlots[sIdx];
      if (flashcardBudget > 0 && sIdx === daySlots.length - 1 && d % 2 === 0) {
        const dur = Math.min(30, slot.durationMinutes, flashcardBudget);
        flashcardBudget -= dur;
        blocks.push({
          id: `algo-${d}-${sIdx}`,
          date,
          startTime: formatHourMinute(slot.startHour),
          durationMinutes: dur,
          title: 'Révision espacée Flashcards SRS',
          subjectId: null,
          subjectName: 'Transversal',
          taskType: 'REVISION',
          priority: 'MEDIUM',
          source: 'ALGO',
          rationale: `${params.dueFlashcardsCount} carte(s) à réviser pour maintenir la rétention.`,
        });
        continue;
      }

      const nextTask = scoredTasks.find((t) => t.remainingMinutes > 0);
      if (nextTask) {
        const dur = Math.min(slot.durationMinutes, nextTask.remainingMinutes);
        nextTask.remainingMinutes -= dur;
        const sub = nextTask.task.subjectId ? subjectById.get(nextTask.task.subjectId) : null;
        blocks.push({
          id: `algo-${d}-${sIdx}`,
          date,
          startTime: formatHourMinute(slot.startHour),
          durationMinutes: Math.max(25, dur),
          title: nextTask.task.title,
          subjectId: sub?.id || null,
          subjectName: sub?.name || 'Général',
          taskType: nextTask.task.type || 'HOMEWORK',
          priority: nextTask.task.priority,
          source: 'ALGO',
          linkedTaskId: nextTask.task.id,
          rationale: nextTask.task.dueDate
            ? `Échéance ${nextTask.task.dueDate} · Score d’urgence ${Math.round(nextTask.score)}`
            : `Priorisé selon coefficient et retard éventuel`,
        });
      } else if (params.subjects.length > 0) {
        // Fill remaining target with highest deficit/coeff subject revision
        const sortedSubs = [...params.subjects].sort(
          (a, b) => (deficits.get(b.id) || 0) * b.coefficient - (deficits.get(a.id) || 0) * a.coefficient
        );
        const sub = sortedSubs[(d + sIdx) % sortedSubs.length];
        const deficit = deficits.get(sub.id) || 0;
        blocks.push({
          id: `algo-${d}-${sIdx}`,
          date,
          startTime: formatHourMinute(slot.startHour),
          durationMinutes: slot.durationMinutes,
          title: `Consolidation — ${sub.name}`,
          subjectId: sub.id,
          subjectName: sub.name,
          taskType: 'REVISION',
          priority: deficit > 1.5 ? 'HIGH' : 'MEDIUM',
          source: 'ALGO',
          rationale:
            deficit > 0
              ? `Écart de ${deficit.toFixed(1)} pt sous l’objectif (${sub.targetAverage}/20)`
              : `Entretien hebdomadaire (coeff. ${sub.coefficient})`,
        });
      }
    }
  }

  const totalMinutes = blocks.reduce((acc, b) => acc + b.durationMinutes, 0);
  return {
    source: 'ALGO',
    summary: `Planning déterministe généré sur ${days} jour(s) : ${blocks.length} créneaux (${(
      totalMinutes / 60
    ).toFixed(1)} h), classés par échéance, type d'évaluation et écart à l'objectif.`,
    totalMinutes,
    blocks,
  };
}

export function replanCatchUpSchedule(params: {
  existingBlocks: ScheduleBlock[];
  missedMinutes: number;
  urgentSubjectId?: string | null;
  subjects: Subject[];
  blockedWindows: BlockedWindow[];
}): ScheduleBlock[] {
  if (params.existingBlocks.length === 0) return [];
  const extraPerBlock = Math.max(10, Math.min(30, Math.ceil(params.missedMinutes / Math.max(1, Math.min(4, params.existingBlocks.length)))));
  let remainingToDistribute = Math.max(30, params.missedMinutes);
  const urgentSubject = params.subjects.find((s) => s.id === params.urgentSubjectId);

  const updated = params.existingBlocks.map((block, idx) => {
    if (remainingToDistribute <= 0) return block;
    if (block.durationMinutes >= 90) return block;
    const addMin = Math.min(extraPerBlock, 90 - block.durationMinutes, remainingToDistribute);
    if (addMin <= 0) return block;
    remainingToDistribute -= addMin;
    return {
      ...block,
      durationMinutes: block.durationMinutes + addMin,
      priority: idx < 2 ? ('HIGH' as const) : block.priority,
      rationale: `${block.rationale} · +${addMin} min (rattrapage)`,
    };
  });

  if (remainingToDistribute >= 25) {
    const lastDate = updated[updated.length - 1]?.date || new Date().toISOString().slice(0, 10);
    const slot = findAvailableSlots(params.blockedWindows, remainingToDistribute)[0];
    updated.push({
      id: `catchup-${Date.now()}`,
      date: addDaysIso(lastDate, 1),
      startTime: formatHourMinute(slot?.startHour ?? 18),
      durationMinutes: Math.min(90, remainingToDistribute),
      title: urgentSubject ? `Séance rattrapage — ${urgentSubject.name}` : 'Séance de rattrapage ciblée',
      subjectId: urgentSubject?.id || null,
      subjectName: urgentSubject?.name || 'Transversal',
      taskType: 'REVISION',
      priority: 'HIGH',
      source: updated[0]?.source || 'ALGO',
      rationale: 'Créneau ajouté automatiquement par le mode rattrapage.',
    });
  }
  return updated;
}

export async function requestAiSchedule(params: {
  startDate: string;
  daysCount: number;
  dailyTargetsByWeekday: number[];
  blockedWindows: BlockedWindow[];
  subjects: Subject[];
  tasks: StudyTask[];
  dueFlashcardsCount: number;
  objectiveNote: string;
}): Promise<GeneratedScheduleResult> {
  const data = await postAiScheduleRequest({
    startDate: params.startDate,
    daysCount: params.daysCount,
    dailyTargetsByWeekday: params.dailyTargetsByWeekday,
    blockedWindows: params.blockedWindows,
    subjects: params.subjects.map((s) => ({
      name: s.name,
      coefficient: s.coefficient,
      targetAverage: s.targetAverage,
      weeklyGoalHours: s.weeklyGoalHours,
    })),
    tasks: params.tasks
      .filter((t) => t.status !== 'DONE')
      .map((t) => ({
        title: t.title,
        type: t.type,
        priority: t.priority,
        dueDate: t.dueDate,
        estimatedMinutes: t.estimatedMinutes,
        subjectName: params.subjects.find((s) => s.id === t.subjectId)?.name || 'Général',
      })),
    dueFlashcardsCount: params.dueFlashcardsCount,
    objectiveNote: params.objectiveNote,
  });

  const subjectByName = new Map(params.subjects.map((s) => [s.name.toLowerCase(), s]));
  const blocks: ScheduleBlock[] = (Array.isArray(data.blocks) ? data.blocks : []).map((b: any, idx: number) => {
    const rawSub = String(b.subjectName || 'Général');
    const matched = subjectByName.get(rawSub.toLowerCase());
    const validType =
      b.taskType === 'EXAM' || b.taskType === 'REVISION' || b.taskType === 'PROJECT' ? b.taskType : 'HOMEWORK';
    const validPriority = b.priority === 'HIGH' || b.priority === 'LOW' ? b.priority : 'MEDIUM';
    return {
      id: `ai-${Date.now()}-${idx}`,
      date: typeof b.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? b.date : params.startDate,
      startTime: typeof b.startTime === 'string' ? b.startTime.slice(0, 5) : '18:00',
      durationMinutes: Math.max(25, Math.min(120, Number(b.durationMinutes) || 45)),
      title: String(b.title || 'Bloc de révision').slice(0, 180),
      subjectId: matched?.id || null,
      subjectName: matched?.name || rawSub,
      taskType: validType,
      priority: validPriority,
      source: 'AI' as const,
      rationale: String(b.rationale || 'Proposé par l’assistant IA selon vos priorités.'),
    };
  });

  return {
    source: 'AI',
    summary: String(data.summary || 'Planning optimisé par IA.'),
    totalMinutes: blocks.reduce((acc, b) => acc + b.durationMinutes, 0),
    blocks,
  };
}

export async function requestNoteToFlashcards(params: {
  title: string;
  content: string;
  subjectName: string;
  maxCards?: number;
}): Promise<{
  keyTakeaway: string;
  summaryPoints: string[];
  cards: Array<{ front: string; back: string; tag?: string }>;
}> {
  const data = await postNoteToFlashcardsRequest(params);
  return {
    keyTakeaway: String(data.keyTakeaway || ''),
    summaryPoints: Array.isArray(data.summaryPoints) ? data.summaryPoints : [],
    cards: Array.isArray(data.cards) ? data.cards : [],
  };
}

export function getWeakFlashcards(cards: Flashcard[]): Flashcard[] {
  const now = Date.now();
  return [...cards]
    .filter((c) => c.easeFactor < 2.35 || c.repetitions <= 1 || c.nextReviewAt <= now)
    .sort((a, b) => a.easeFactor - b.easeFactor || a.nextReviewAt - b.nextReviewAt);
}
