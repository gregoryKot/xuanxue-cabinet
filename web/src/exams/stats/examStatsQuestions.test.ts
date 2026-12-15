import { describe, expect, it } from 'vitest';
import { makeQuestion, makeStats } from './examStatsFixtures';
import {
  formatMonthLine,
  formatQuestionPrompt,
  formatQuestionStat,
  formatReasonLine,
  formatVideoLine,
  hasHiddenQuestions,
  visibleQuestions,
  formatTrapLine,
  monthBarPercent,
  pickMonths,
  truncateText,
} from './examStatsQuestions';

describe('truncateText', () => {
  it('короткий текст не трогает, длинный обрезает с «…» и схлопывает переносы', () => {
    expect(truncateText('Сколько\n  ног у паука?', 80)).toBe('Сколько ног у паука?');
    const cut = truncateText('а'.repeat(100), 80);
    expect(cut).toHaveLength(80);
    expect(cut.endsWith('…')).toBe(true);
  });

  it('вырезает чужие маркеры акцента', () => {
    expect(truncateText('Что **значит** «ци»?', 80)).toBe('Что значит «ци»?');
    expect(formatQuestionPrompt(makeQuestion('a', 0.5, { prompt: '**x**' }))).toBe('x');
  });
});

describe('строки вопроса', () => {
  it('доля верных — целые проценты, у текстового вопроса процента нет', () => {
    expect(formatQuestionStat(makeQuestion('a', 2 / 3, { askedCount: 6 }))).toBe(
      'Верно **67%**, ответов: 6',
    );
    expect(formatQuestionStat(makeQuestion('a', undefined, { askedCount: 4 }))).toBe(
      'Ответов: 4',
    );
  });

  it('мало ответов — помета вместо того, чтобы прятать вопрос', () => {
    expect(formatQuestionStat(makeQuestion('a', 0.5, { askedCount: 2 }))).toBe(
      'Верно **50%**, ответов: 2 · мало ответов',
    );
    expect(formatQuestionStat(makeQuestion('a', undefined, { askedCount: 1 }))).toBe(
      'Ответов: 1 · мало ответов',
    );
  });

  it('объяснение выбора и видео — только когда есть что показать', () => {
    expect(formatReasonLine(makeQuestion('a', 1))).toBeNull();
    expect(
      formatReasonLine(makeQuestion('a', 1, { reasonCount: 0, reasonAnsweredCount: 0 })),
    ).toBeNull();
    expect(
      formatReasonLine(makeQuestion('a', 1, { reasonCount: 2, reasonAnsweredCount: 5 })),
    ).toBe('Объяснили выбор **2 из 5**');
    expect(formatVideoLine(makeQuestion('a', 1))).toBeNull();
    expect(formatVideoLine(makeQuestion('a', 1, { videoAnswerCount: 3 }))).toBe(
      'Видео-ответов: **3**',
    );
  });

  it('ловушка: текст варианта, число раз и склонение', () => {
    const trap = (text: string, chosenCount: number) =>
      formatTrapLine(makeQuestion('a', 0.5, { trap: { text, chosenCount } }));
    expect(trap('пять', 1)).toBe('Чаще всего ошибаются на «пять»: **1** раз');
    expect(trap('пять', 3)).toBe('Чаще всего ошибаются на «пять»: **3** раза');
    expect(trap('', 7)).toBe('Чаще всего ошибаются на «вариант без подписи»: **7** раз');
    expect(formatTrapLine(makeQuestion('a', 0.5))).toBeNull();
  });
});

describe('сворачивание списка', () => {
  const many = (count: number) =>
    Array.from({ length: count }, (_, n) => makeQuestion(`q${n}`, 0.5));

  it('до десяти — всё, больше — первые десять, пока не нажали «показать все»', () => {
    expect(hasHiddenQuestions(many(10))).toBe(false);
    expect(hasHiddenQuestions(many(11))).toBe(true);
    expect(visibleQuestions(many(25), false)).toHaveLength(10);
    expect(visibleQuestions(many(25), true)).toHaveLength(25);
  });
});

describe('месяцы', () => {
  const months = [
    { month: '2026-10', submittedCount: 4 },
    { month: '2026-11', submittedCount: 12 },
  ];

  it('показывает динамику только от двух месяцев', () => {
    expect(pickMonths(makeStats({ months: months.slice(0, 1) }))).toBeNull();
    expect(pickMonths(makeStats({ months }))).toEqual(months);
  });

  it('строка и ширина полоски от максимума', () => {
    const [first = { month: '', submittedCount: 0 }, second = first] = months;
    expect(formatMonthLine(second)).toBe('ноябрь 2026 — **12**');
    expect(monthBarPercent(second, months)).toBe(100);
    expect(monthBarPercent(first, months)).toBe(33);
  });
});
