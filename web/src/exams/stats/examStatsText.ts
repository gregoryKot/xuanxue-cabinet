// Человеческий текст раздела «Статистика» экзамена — чистые функции, юнит-тест
// без DOM и сети (CLAUDE.md «Тесты»). Каждая строка возвращает `null`, когда
// честных данных нет: ни «0 минут», ни «NaN%» на экране не появляется
// (docs/adr/0025, shared/src/exam-stats.ts). Числа обёрнуты в `**…**` —
// акцент рисует RichText (ADR-0124).
import { formatAnswerLines } from './examStatsAnswers';
import { formatTimingLines } from './examStatsTiming';
import {
  GRADING_OUTCOMES,
  pluralRu,
  type ExamStatsDto,
  type ExamStatsOutcomeCounts,
  type GradingOutcome,
} from '@xuanxue/shared';

export const NOTHING_STARTED_MESSAGE =
  'Пока нечего показать: этот экзамен ещё никто не начинал.';
export const NOTHING_SUBMITTED_MESSAGE =
  'Сданных работ пока нет — статистика появится после первой сдачи.';

const PERCENT = 100;

const STUDENT_GENITIVE = {
  one: 'ученика',
  few: 'учеников',
  many: 'учеников',
  other: 'ученика',
};
const STUDENT_NOMINATIVE = {
  one: 'ученик',
  few: 'ученика',
  many: 'учеников',
  other: 'ученика',
};
const WORK_FORMS = { one: 'работа', few: 'работы', many: 'работ', other: 'работы' };

// Порядок строк на экране: от лучшего итога к худшему (GRADING_OUTCOMES идёт
// в порядке схемы, а не смысла).
const OUTCOME_ORDER: readonly GradingOutcome[] = ['passed', 'needs_work', 'failed'];

/** Подписи итогов — как у учителя на экране проверки (GRADING_OUTCOME_LABELS_RU),
 * в нижнем регистре: строка читается фразой. */
const OUTCOME_LINE_LABELS: Record<GradingOutcome, string> = {
  passed: 'сдан',
  needs_work: 'доработать',
  failed: 'не сдан',
};
const OUTCOME_RETAKE_LABELS: Record<GradingOutcome, string> = {
  passed: 'сдали',
  needs_work: 'на доработку',
  failed: 'не сдали',
};

function sumOutcomes(counts: ExamStatsOutcomeCounts): number {
  return GRADING_OUTCOMES.reduce((sum, outcome) => sum + counts[outcome], 0);
}

/** Главное число страницы. `null` — экзамен никто не начинал (см. emptyMessage). */
export function formatHeadline(stats: ExamStatsDto): string | null {
  const started = stats.startedStudents;
  if (started === 0) return null;
  const students = pluralRu(started, STUDENT_GENITIVE);
  if (stats.passedStudents > 0 || sumOutcomes(stats.outcomes) > 0) {
    return `Сдали **${stats.passedStudents} из ${started}** ${students}`;
  }
  if (stats.submittedStudents > 0) {
    return `Сдали работу **${stats.submittedStudents} из ${started}** ${students}`;
  }
  return `Начали экзамен: **${started}** ${pluralRu(started, STUDENT_NOMINATIVE)}`;
}

/** Что сказать под главным числом, когда факты не из чего считать. */
export function formatEmptyNote(stats: ExamStatsDto): string | null {
  if (stats.startedStudents === 0) return NOTHING_STARTED_MESSAGE;
  if (stats.submittedStudents === 0) return NOTHING_SUBMITTED_MESSAGE;
  return null;
}

function formatQueueLines(stats: ExamStatsDto): string[] {
  const { awaitingReview, inProgress, expired } = stats.attempts;
  const lines: string[] = [];
  if (awaitingReview > 0) {
    lines.push(
      `Ждут проверки: **${awaitingReview}** ${pluralRu(awaitingReview, WORK_FORMS)}`,
    );
  }
  if (inProgress > 0) lines.push(`В работе сейчас: **${inProgress}**`);
  if (expired > 0) {
    lines.push(
      `Закрылись по времени без кнопки «Сдать»: **${expired}** ${pluralRu(expired, WORK_FORMS)}`,
    );
  }
  return lines;
}

/** Итоги проверки одной строкой: три отдельные строки растягивали список
 * фактов (отзыв владельца 2026-12-15, «думай об удобстве»). Все три итога —
 * «не сдан 0%» тоже факт, а пропавший итог читался бы потерянным. */
function formatOutcomeLines(stats: ExamStatsDto): string[] {
  const total = sumOutcomes(stats.outcomes);
  if (total === 0) return [];
  const parts = OUTCOME_ORDER.map((outcome) => {
    const percent = Math.round((stats.outcomes[outcome] / total) * PERCENT);
    return `${OUTCOME_LINE_LABELS[outcome]} **${percent}%**`;
  });
  return [`Оценки учителя: ${parts.join(' · ')} (из ${total})`];
}

function formatRetakeLines(stats: ExamStatsDto): string[] {
  const { students, lastOutcomes } = stats.retakes;
  if (students === 0) return [];
  const lines = [
    `Пересдавали: **${students} ${pluralRu(students, STUDENT_NOMINATIVE)}**`,
  ];
  const ended = OUTCOME_ORDER.filter((outcome) => lastOutcomes[outcome] > 0).map(
    (outcome) => `${OUTCOME_RETAKE_LABELS[outcome]} **${lastOutcomes[outcome]}**`,
  );
  if (ended.length > 0) lines.push(`Чем кончилась пересдача: ${ended.join(', ')}`);
  return lines;
}

/** Короткие факты по одному в строке; пустой список — нечего показать. */
export function formatFacts(stats: ExamStatsDto): string[] {
  if (stats.startedStudents === 0) return [];
  return [
    ...formatQueueLines(stats),
    ...formatOutcomeLines(stats),
    ...formatRetakeLines(stats),
    ...formatTimingLines(stats),
    ...formatAnswerLines(stats),
  ];
}
