// Блок «Автопроверка» раздела «Статистика» экзамена — чистые функции
// (ADR-0202, дополнение 2026-12-15). Это доля верных автопроверкой по
// ответам учеников, а не оценка и не балл: оценка учителя качественная
// (ADR-0038), поэтому в тексте нет слов «балл» и «оценка» в роли числа.
import { pluralRu, type ExamStatsAutoCheckDto } from '@xuanxue/shared';

const PERCENT = 100;
const WORK_GENITIVE = { one: 'работы', few: 'работ', many: 'работ', other: 'работы' };

export const AUTO_CHECK_TITLE = 'Автопроверка';
export const AUTO_CHECK_NOTE =
  'Считаем только вопросы с вариантами, по ответам учеников — без оценки учителя';

type AutoCheck = ExamStatsAutoCheckDto;

export function formatAutoCheckPerfect(autoCheck: AutoCheck): string {
  const { perfectCount, worksCount } = autoCheck;
  return `Без ошибок — **${perfectCount} из ${worksCount}** ${pluralRu(worksCount, WORK_GENITIVE)}`;
}

export function formatAutoCheckMedian(autoCheck: AutoCheck): string {
  return `Обычно верно **${autoCheck.medianCorrectPercent}%** вопросов с вариантами`;
}

type Bucket = AutoCheck['buckets'][number];

/** Подпись корзины по соседней сверху (`higher`): «100%», «75–99%», «меньше 25%». */
export function formatBucketLabel(bucket: Bucket, higher?: Bucket): string {
  if (!higher) return `${bucket.fromPercent}%`;
  if (bucket.fromPercent === 0) return `меньше ${higher.fromPercent}%`;
  return `${bucket.fromPercent}–${higher.fromPercent - 1}%`;
}

export function formatBucketLine(bucket: Bucket, higher?: Bucket): string {
  return `${formatBucketLabel(bucket, higher)} — **${bucket.count}**`;
}

/** Ширина полоски в процентах от самой большой корзины. Работ в блоке не
 * меньше одной (иначе блока нет), максимум не меньше единицы. */
export function bucketBarPercent(bucket: Bucket, buckets: readonly Bucket[]): number {
  const max = Math.max(...buckets.map((entry) => entry.count));
  return Math.round((bucket.count / max) * PERCENT);
}
