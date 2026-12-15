// Чистая логика статистики экзамена (ADR-0202) — без Mongo и DI, юнит-тест
// рядом. Только агрегаты: id ученика нужен, чтобы посчитать «сколько учеников»
// и пересдачи, и в ответ не уходит (SECURITY.md, PII — минимум). Оценка
// качественная (ADR-0038) — доли, медианы, счётчики; баллов нет.
import {
  EXAM_STATS_MONTHS_LIMIT,
  GRADING_OUTCOMES,
  type ExamAttemptStatus,
  type ExamStatsDto,
  type ExamStatsMonthDto,
  type ExamStatsOutcomeCounts,
  type GradingOutcome,
} from '@xuanxue/shared';
import type { ItemStatsAccumulator } from './exam-item-stats-accumulate';
import { buildAutoCheck, type AttemptAutoScore } from './exam-stats-auto-check';
import { buildQuestionRows, type ExamStatsBankItem } from './exam-stats-questions';
import {
  intervalOrNull,
  medianOf,
  roundHours,
  roundMinutes,
  submittedMonthKey,
} from './exam-stats-time';

export interface ExamStatsAttempt {
  id: string;
  userId: string;
  attemptNo: number;
  status: ExamAttemptStatus;
  startedAt: Date;
  submittedAt?: Date;
  expired: boolean;
}

export interface ExamStatsGrading {
  attemptId: string;
  outcome: GradingOutcome;
  /** Доменное «сейчас» проверки (ExamGradingsService.grade). Не `createdAt`:
   * его ставят часы Mongo, мимо `Settings.now`, и он расходится с
   * `submittedAt` попытки (CLAUDE.md «Детерминизм»; CI #653). Повторная
   * оценка сдвигает `gradedAt` — медиана это переживает. */
  gradedAt: Date;
}

export interface ExamStatsInput {
  examId: string;
  attempts: readonly ExamStatsAttempt[];
  gradings: readonly ExamStatsGrading[];
  accByItem: ReadonlyMap<string, ItemStatsAccumulator>;
  items: ReadonlyMap<string, ExamStatsBankItem>;
  videoByItem: ReadonlyMap<string, number>;
  /** Автопроверка по сданным работам с вопросами с вариантами. */
  autoScores: readonly AttemptAutoScore[];
}

function emptyOutcomes(): ExamStatsOutcomeCounts {
  return Object.fromEntries(
    GRADING_OUTCOMES.map((outcome) => [outcome, 0]),
  ) as ExamStatsOutcomeCounts;
}

function isSubmitted(attempt: ExamStatsAttempt): boolean {
  return attempt.status === 'submitted' || attempt.status === 'graded';
}

function countMonths(submitted: readonly ExamStatsAttempt[]): ExamStatsMonthDto[] {
  const byMonth = new Map<string, number>();
  for (const attempt of submitted) {
    if (!attempt.submittedAt) continue;
    const key = submittedMonthKey(attempt.submittedAt);
    byMonth.set(key, (byMonth.get(key) ?? 0) + 1);
  }
  return [...byMonth]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-EXAM_STATS_MONTHS_LIMIT)
    .map(([month, submittedCount]) => ({ month, submittedCount }));
}

/** Итог последней (по номеру) оценённой работы у учеников с 2+ сданными. */
function retakeStats(
  submitted: readonly ExamStatsAttempt[],
  gradingByAttempt: ReadonlyMap<string, ExamStatsGrading>,
): ExamStatsDto['retakes'] {
  const byUser = new Map<string, ExamStatsAttempt[]>();
  for (const attempt of submitted) {
    byUser.set(attempt.userId, [...(byUser.get(attempt.userId) ?? []), attempt]);
  }
  const lastOutcomes = emptyOutcomes();
  let students = 0;
  for (const own of byUser.values()) {
    if (own.length < 2) continue;
    students += 1;
    const graded = own
      .filter((attempt) => gradingByAttempt.has(attempt.id))
      .sort((a, b) => b.attemptNo - a.attemptNo)[0];
    const grading = graded ? gradingByAttempt.get(graded.id) : undefined;
    if (grading) lastOutcomes[grading.outcome] += 1;
  }
  return { students, lastOutcomes };
}

export function computeExamStats(input: ExamStatsInput): ExamStatsDto {
  const { attempts, gradings } = input;
  const submitted = attempts.filter(isSubmitted);
  const attemptById = new Map(attempts.map((a) => [a.id, a]));
  const gradingByAttempt = new Map(gradings.map((g) => [g.attemptId, g]));

  const outcomes = emptyOutcomes();
  const passedUsers = new Set<string>();
  const reviewHours: number[] = [];
  for (const grading of gradings) {
    outcomes[grading.outcome] += 1;
    const attempt = attemptById.get(grading.attemptId);
    if (!attempt) continue;
    if (grading.outcome === 'passed') passedUsers.add(attempt.userId);
    if (!attempt.submittedAt) continue;
    const hours = intervalOrNull(attempt.submittedAt, grading.gradedAt, 'hours');
    if (hours !== null) reviewHours.push(hours);
  }

  const solveMinutes: number[] = [];
  for (const attempt of submitted) {
    if (attempt.expired || !attempt.submittedAt) continue;
    const minutes = intervalOrNull(attempt.startedAt, attempt.submittedAt, 'minutes');
    if (minutes !== null) solveMinutes.push(minutes);
  }

  const medianSolveMinutes = roundMinutes(medianOf(solveMinutes));
  const medianReviewHours = roundHours(medianOf(reviewHours));
  const autoCheck = buildAutoCheck(input.autoScores);

  return {
    examId: input.examId,
    startedStudents: new Set(attempts.map((a) => a.userId)).size,
    submittedStudents: new Set(submitted.map((a) => a.userId)).size,
    passedStudents: passedUsers.size,
    attempts: {
      inProgress: attempts.filter((a) => a.status === 'in_progress').length,
      awaitingReview: attempts.filter((a) => a.status === 'submitted').length,
      graded: attempts.filter((a) => a.status === 'graded').length,
      expired: submitted.filter((a) => a.expired).length,
    },
    outcomes,
    retakes: retakeStats(submitted, gradingByAttempt),
    ...(medianSolveMinutes !== undefined ? { medianSolveMinutes } : {}),
    solveSampleSize: solveMinutes.length,
    ...(medianReviewHours !== undefined ? { medianReviewHours } : {}),
    reviewSampleSize: reviewHours.length,
    videoAnswerCount: [...input.videoByItem.values()].reduce((a, b) => a + b, 0),
    ...(autoCheck ? { autoCheck } : {}),
    questions: buildQuestionRows(input.accByItem, input.items, input.videoByItem),
    months: countMonths(submitted),
  };
}
