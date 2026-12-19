// Вопросы и месяцы в разделе «Статистика» экзамена — чистые функции для
// ExamStatsQuestions.tsx и ExamStatsMonths.tsx (CLAUDE.md «Логика вне
// компонентов»). Порог ответов берём из shared: на двух ответах «50%» —
// случайность, а не трудность вопроса.
import {
  EXAM_STATS_MIN_ANSWERS,
  formatMonthRu,
  pluralRu,
  type ExamStatsDto,
  type ExamStatsMonthDto,
  type ExamStatsQuestionDto,
} from '@xuanxue/shared';

const PROMPT_MAX_CHARS = 80;
const TRAP_MAX_CHARS = 50;
const PERCENT = 100;
const TIMES_FORMS = { one: 'раз', few: 'раза', many: 'раз', other: 'раза' };
const NO_LABEL_OPTION = 'вариант без подписи';
const ELLIPSIS = '…';
const FEW_ANSWERS_NOTE = 'мало ответов';

/** Формулировку учитель пишет с переносами, ссылками и своими `**` — на
 * карточке нужна одна короткая строка, а чужой маркер акцента сломал бы
 * разбор в RichText. */
export function truncateText(text: string, maxChars: number): string {
  const flat = text.replaceAll('**', '').replace(/\s+/g, ' ').trim();
  if (flat.length <= maxChars) return flat;
  return `${flat.slice(0, maxChars - 1).trimEnd()}${ELLIPSIS}`;
}

export function formatQuestionPrompt(question: ExamStatsQuestionDto): string {
  return truncateText(question.prompt, PROMPT_MAX_CHARS);
}

/** Сколько вопросов показываем до «Показать все». */
const QUESTIONS_COLLAPSED_COUNT = 10;

export function visibleQuestions(
  questions: ExamStatsQuestionDto[],
  showAll: boolean,
): ExamStatsQuestionDto[] {
  return showAll ? questions : questions.slice(0, QUESTIONS_COLLAPSED_COUNT);
}

export function hasHiddenQuestions(questions: ExamStatsQuestionDto[]): boolean {
  return questions.length > QUESTIONS_COLLAPSED_COUNT;
}

/** «Верно 67%, ответов: 6»; у вопроса без вариантов процента нет — «Ответов: 6».
 * На малом числе ответов доля случайна — вопрос помечаем, а не прячем. */
export function formatQuestionStat(question: ExamStatsQuestionDto): string {
  const { correctRate, askedCount } = question;
  const base =
    correctRate === undefined
      ? `Ответов: ${askedCount}`
      : `Верно **${Math.round(correctRate * PERCENT)}%**, ответов: ${askedCount}`;
  return askedCount < EXAM_STATS_MIN_ANSWERS ? `${base} · ${FEW_ANSWERS_NOTE}` : base;
}

/** «Объяснили выбор 2 из 5»; `null` — вопрос без объяснений или выбор никто не делал. */
export function formatReasonLine(question: ExamStatsQuestionDto): string | null {
  const { reasonCount, reasonAnsweredCount } = question;
  if (reasonCount === undefined || !reasonAnsweredCount) return null;
  return `Объяснили выбор **${reasonCount} из ${reasonAnsweredCount}**`;
}

export function formatVideoLine(question: ExamStatsQuestionDto): string | null {
  if (question.videoAnswerCount <= 0) return null;
  return `Видео-ответов: **${question.videoAnswerCount}**`;
}

/** Самая частая ошибка; `null` — неверные варианты никто не выбирал. */
export function formatTrapLine(question: ExamStatsQuestionDto): string | null {
  const { trap } = question;
  if (!trap) return null;
  const text = truncateText(trap.text, TRAP_MAX_CHARS) || NO_LABEL_OPTION;
  const times = pluralRu(trap.chosenCount, TIMES_FORMS);
  return `Чаще всего ошибаются на «${text}»: **${trap.chosenCount}** ${times}`;
}

/** Динамика — только когда есть что сравнивать: один месяц — не динамика. */
export function pickMonths(stats: ExamStatsDto): ExamStatsMonthDto[] | null {
  return stats.months.length >= 2 ? stats.months : null;
}

export function formatMonthLine(month: ExamStatsMonthDto): string {
  return `${formatMonthRu(month.month)} — **${month.submittedCount}**`;
}

/** Ширина полоски в процентах от самого длинного месяца. */
export function monthBarPercent(
  month: ExamStatsMonthDto,
  months: ExamStatsMonthDto[],
): number {
  // В динамике только месяцы с работами (shared/src/exam-stats.ts) — максимум
  // не меньше единицы, делить на ноль нечего.
  const max = Math.max(...months.map((entry) => entry.submittedCount));
  return Math.round((month.submittedCount / max) * PERCENT);
}
