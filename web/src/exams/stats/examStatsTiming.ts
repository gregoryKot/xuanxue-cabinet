// Время в разделе «Статистика» экзамена: сколько решают и как быстро проверяют.
// Отдельно от examStatsText.ts из-за потолка размера файла (CLAUDE.md
// «Храповики»). Медиана, а не среднее: одна работа, забытая открытой на
// сутки, среднее портит, и «в среднем» было бы неправдой про типичного ученика.
import { pluralRu, type ExamStatsDto } from '@xuanxue/shared';

const MINUTES_IN_HOUR = 60;
const HOURS_IN_DAY = 24;
// Двое суток: до них «~30 ч» понятнее «~1 дня», после — часы уже считать лень.
const HOURS_BEFORE_DAYS = 48;

const MINUTE_FORMS = { one: 'минуту', few: 'минуты', many: 'минут', other: 'минуты' };
const DAY_FORMS = { one: 'день', few: 'дня', many: 'дней', other: 'дня' };
const WORK_DATIVE = { one: 'работе', few: 'работам', many: 'работам', other: 'работам' };

/** Длительность словами, с «~»: это медиана, а не точное время. 59.6 минуты округляется до часа, а не до «60 минут». */
export function formatDuration(totalMinutes: number): string {
  const rounded = Math.round(totalMinutes);
  if (rounded < 1) return 'меньше минуты';
  if (rounded < MINUTES_IN_HOUR) return `~${rounded} ${pluralRu(rounded, MINUTE_FORMS)}`;
  const hours = Math.floor(rounded / MINUTES_IN_HOUR);
  const minutes = rounded % MINUTES_IN_HOUR;
  return minutes === 0 ? `~${hours} ч` : `~${hours} ч ${minutes} мин`;
}

/** Срок проверки: меньше часа — минуты, до двух суток — часы, дальше — дни. */
export function formatReviewDuration(hours: number): string {
  if (hours < 1) return formatDuration(hours * MINUTES_IN_HOUR);
  if (hours < HOURS_BEFORE_DAYS) return `~${Math.round(hours)} ч`;
  const days = Math.round(hours / HOURS_IN_DAY);
  return `~${days} ${pluralRu(days, DAY_FORMS)}`;
}

// Медиана есть только при непустой выборке (shared/src/exam-stats.ts) —
// размер рядом с ней всегда больше нуля.
function sampleSuffix(size: number): string {
  return ` (по ${size} ${pluralRu(size, WORK_DATIVE)})`;
}

export function formatTimingLines(stats: ExamStatsDto): string[] {
  const lines: string[] = [];
  if (stats.medianSolveMinutes !== undefined) {
    // Медиана, а не среднее: одна работа, забытая открытой на сутки, среднее портит.
    lines.push(
      `Обычно решают за **${formatDuration(stats.medianSolveMinutes)}**${sampleSuffix(stats.solveSampleSize)}`,
    );
  }
  if (stats.medianReviewHours !== undefined) {
    lines.push(
      `Ответ учителя приходит за **${formatReviewDuration(stats.medianReviewHours)}**${sampleSuffix(stats.reviewSampleSize)}`,
    );
  }
  return lines;
}
