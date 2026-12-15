// Автопроверка сданных работ (ADR-0202, дополнение 2026-12-15): в скольких
// работах все вопросы с вариантами отвечены верно и как работы делятся по
// доле верных. Чистая логика без Mongo. «Верно» — то же правило, что у
// статистики вопроса (isFullyCorrect), по снимку попытки (ADR-0022); второй
// реализации нет. Это доля автопроверки, а не оценка: оценка учителя
// качественная (ADR-0038).
import { EXAM_STATS_SCORE_BUCKETS, type ExamStatsAutoCheckDto } from '@xuanxue/shared';
import { isFullyCorrect, type AttemptStatsInput } from './exam-item-stats-accumulate';
import { medianOf } from './exam-stats-time';

const PERCENT = 100;

/** Итог автопроверки одной работы: вопросов с вариантами и верных из них. */
export interface AttemptAutoScore {
  optionQuestions: number;
  correct: number;
}

/** `null` — в работе нет вопросов с вариантами: в автопроверку она не входит.
 * Пропущенный вопрос — неверный (пустой выбор не совпадает с верными). */
export function scoreAttemptAutoCheck(
  attempt: AttemptStatsInput,
): AttemptAutoScore | null {
  const answerByItemId = new Map(attempt.answers.map((a) => [a.itemId, a]));
  let optionQuestions = 0;
  let correct = 0;
  for (const block of attempt.blocks) {
    for (const question of block.questions) {
      if (question.options.length === 0) continue;
      optionQuestions += 1;
      const selectedIds = answerByItemId.get(question.itemId)?.optionIds ?? [];
      if (isFullyCorrect(question.options, selectedIds)) correct += 1;
    }
  }
  return optionQuestions === 0 ? null : { optionQuestions, correct };
}

/** Сводка по работам; пустой список — `undefined`, а не нули (ADR-0025).
 * Доли сравниваются без округления: 99,6% — не «100%». */
export function buildAutoCheck(
  scores: readonly AttemptAutoScore[],
): ExamStatsAutoCheckDto | undefined {
  const shares = scores.map((score) => score.correct / score.optionQuestions);
  const median = medianOf(shares);
  if (median === undefined) return undefined;
  const buckets = EXAM_STATS_SCORE_BUCKETS.map((fromPercent) => ({
    fromPercent,
    count: shares.filter((share) => bucketOf(share) === fromPercent).length,
  }));
  return {
    worksCount: scores.length,
    perfectCount: scores.filter((score) => score.correct === score.optionQuestions)
      .length,
    medianCorrectPercent: Math.round(median * PERCENT),
    buckets,
  };
}

/** Нижняя граница корзины, в которую попала доля (0..1). Границы 1, 0.75,
 * 0.5, 0.25 точно представимы в double — сравнение без округления. */
function bucketOf(share: number): number {
  let bucket = 0;
  for (const from of EXAM_STATS_SCORE_BUCKETS) {
    if (share >= from / PERCENT) {
      bucket = from;
      break;
    }
  }
  return bucket;
}
