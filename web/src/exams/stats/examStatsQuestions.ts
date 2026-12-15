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
const GROUP_SIZE = 3;
const TIMES_FORMS = { one: 'раз', few: 'раза', many: 'раз', other: 'раза' };
const NO_LABEL_OPTION = 'вариант без подписи';
const ELLIPSIS = '…';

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

type RatedQuestion = ExamStatsQuestionDto & { correctRate: number };

export interface ExamStatsQuestionPick {
  hard: RatedQuestion[];
  easy: RatedQuestion[];
}

/** До трёх самых трудных и до трёх самых лёгких среди вопросов, на которые
 * ответили хотя бы EXAM_STATS_MIN_ANSWERS раз. Группы не пересекаются:
 * вопросы делятся пополам, трудным достаётся лишняя при нечётном числе.
 * Меньше двух подходящих — `null`, блок не показываем. «Трудным» не
 * называем вопрос, на который все ответили верно, «лёгким» — на который
 * никто. */
export function pickQuestions(
  questions: ExamStatsQuestionDto[],
): ExamStatsQuestionPick | null {
  const rated = questions.filter(
    (question): question is RatedQuestion =>
      question.correctRate !== undefined && question.askedCount >= EXAM_STATS_MIN_ANSWERS,
  );
  if (rated.length < 2) return null;
  const sorted = [...rated].sort((a, b) => a.correctRate - b.correctRate);
  const hardCount = Math.min(GROUP_SIZE, Math.ceil(sorted.length / 2));
  const hard = sorted.slice(0, hardCount).filter((question) => question.correctRate < 1);
  const easy = sorted
    .slice(hardCount)
    .reverse()
    .slice(0, GROUP_SIZE)
    .filter((question) => question.correctRate > 0);
  // Обе группы пустыми быть не могут: нет «трудных» — значит, все доли
  // равны 1, и «лёгкие» есть.
  return { hard, easy };
}

export function formatQuestionRate(question: RatedQuestion): string {
  const percent = Math.round(question.correctRate * PERCENT);
  return `Верно **${percent}%**, ответов: ${question.askedCount}`;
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
