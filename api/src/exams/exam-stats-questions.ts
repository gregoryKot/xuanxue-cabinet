// Строки вопросов статистики экзамена (ADR-0202) — чистая логика без Mongo.
// «Верно» уже посчитано накопителем по снимкам попыток (ADR-0022), здесь
// только сборка строки и порядок «трудные сначала»; второй реализации
// подсчёта нет (computeExamItemStats тот же, что у статистики вопроса).
import {
  EXAM_STATS_QUESTIONS_LIMIT,
  type ExamItemStatsDto,
  type ExamStatsQuestionDto,
  type ExamStatsTrapDto,
} from '@xuanxue/shared';
import type { ItemStatsAccumulator } from './exam-item-stats-accumulate';
import { computeExamItemStats, type ItemStatsSource } from './exam-item-stats';

export type ExamStatsBankItem = ItemStatsSource & { prompt: string };

/** Неверный вариант с наибольшим числом выборов; никто не ошибался — нет.
 * Строки удалённых вариантов тоже годятся: ошибку сделали в своё время. */
function pickTrap(options: ExamItemStatsDto['options']): ExamStatsTrapDto | undefined {
  let trap: ExamStatsTrapDto | undefined;
  for (const option of options ?? []) {
    if (option.correct || option.chosenCount === 0) continue;
    if (trap && trap.chosenCount >= option.chosenCount) continue;
    trap = {
      text: option.text,
      chosenCount: option.chosenCount,
      ...(option.imageId !== undefined ? { imageId: option.imageId } : {}),
    };
  }
  return trap;
}

function toQuestionRow(
  item: ExamStatsBankItem,
  accByItem: ReadonlyMap<string, ItemStatsAccumulator>,
  videoCount: number,
): ExamStatsQuestionDto {
  const stats = computeExamItemStats(item, accByItem);
  const trap = pickTrap(stats.options);
  return {
    itemId: item.id,
    kind: item.kind,
    prompt: item.prompt,
    askedCount: stats.askedCount,
    ...(stats.correctRate !== undefined ? { correctRate: stats.correctRate } : {}),
    ...(trap ? { trap } : {}),
    ...(stats.reasonCount !== undefined ? { reasonCount: stats.reasonCount } : {}),
    ...(stats.reasonAnsweredCount !== undefined
      ? { reasonAnsweredCount: stats.reasonAnsweredCount }
      : {}),
    videoAnswerCount: videoCount,
  };
}

/** Трудные сначала: доля по возрастанию, без доли — в конце, при равенстве —
 * у кого больше ответов (на нём доля надёжнее), затем по id для стабильности. */
function compareQuestions(a: ExamStatsQuestionDto, b: ExamStatsQuestionDto): number {
  if (a.correctRate !== b.correctRate) {
    if (a.correctRate === undefined) return 1;
    if (b.correctRate === undefined) return -1;
    return a.correctRate - b.correctRate;
  }
  return b.askedCount - a.askedCount || a.itemId.localeCompare(b.itemId);
}

/** Вопрос, которого нет в банке (`items`), в статистику не попадает. */
export function buildQuestionRows(
  accByItem: ReadonlyMap<string, ItemStatsAccumulator>,
  items: ReadonlyMap<string, ExamStatsBankItem>,
  videoByItem: ReadonlyMap<string, number>,
): ExamStatsQuestionDto[] {
  const rows: ExamStatsQuestionDto[] = [];
  for (const itemId of accByItem.keys()) {
    const item = items.get(itemId);
    if (item) rows.push(toQuestionRow(item, accByItem, videoByItem.get(itemId) ?? 0));
  }
  return rows.sort(compareQuestions).slice(0, EXAM_STATS_QUESTIONS_LIMIT);
}
