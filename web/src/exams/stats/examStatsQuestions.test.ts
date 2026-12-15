import { describe, expect, it } from 'vitest';
import { makeQuestion, makeStats } from './examStatsFixtures';
import {
  formatMonthLine,
  formatQuestionPrompt,
  formatQuestionRate,
  formatTrapLine,
  monthBarPercent,
  pickMonths,
  pickQuestions,
  truncateText,
} from './examStatsQuestions';

const ids = (list: { itemId: string }[]) => list.map((question) => question.itemId);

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

describe('pickQuestions', () => {
  it('меньше двух вопросов с достаточным числом ответов — блока нет', () => {
    expect(pickQuestions([makeQuestion('a', 0.5)])).toBeNull();
    expect(
      pickQuestions([makeQuestion('a', 0.5), makeQuestion('b', 0.2, { askedCount: 2 })]),
    ).toBeNull();
    expect(
      pickQuestions([makeQuestion('a', undefined), makeQuestion('b', 0.2)]),
    ).toBeNull();
  });

  it('трудные — с наименьшей долей, лёгкие — с наибольшей, без пересечения', () => {
    const questions = [
      makeQuestion('q1', 0.9),
      makeQuestion('q2', 0.1),
      makeQuestion('q3', 0.5),
      makeQuestion('q4', 0.3),
      makeQuestion('q5', 0.7),
    ];
    const pick = pickQuestions(questions);
    expect(ids(pick?.hard ?? [])).toEqual(['q2', 'q4', 'q3']);
    expect(ids(pick?.easy ?? [])).toEqual(['q1', 'q5']);
  });

  it('два вопроса — по одному в каждой группе', () => {
    const pick = pickQuestions([makeQuestion('a', 0.8), makeQuestion('b', 0.2)]);
    expect(ids(pick?.hard ?? [])).toEqual(['b']);
    expect(ids(pick?.easy ?? [])).toEqual(['a']);
  });

  it('на семи вопросах групп не больше трёх', () => {
    const questions = [1, 2, 3, 4, 5, 6, 7].map((n) => makeQuestion(`q${n}`, n / 10));
    const pick = pickQuestions(questions);
    expect(pick?.hard).toHaveLength(3);
    expect(pick?.easy).toHaveLength(3);
  });

  it('все ответили верно — «трудных» нет; все неверно — «лёгких» нет', () => {
    const allRight = pickQuestions([makeQuestion('a', 1), makeQuestion('b', 1)]);
    expect(allRight?.hard).toEqual([]);
    expect(ids(allRight?.easy ?? [])).toEqual(['b']);
    const allWrong = pickQuestions([makeQuestion('a', 0), makeQuestion('b', 0)]);
    expect(allWrong?.easy).toEqual([]);
    expect(pickQuestions([])).toBeNull();
  });
});

describe('строки вопроса', () => {
  it('доля верных — целые проценты', () => {
    const question = {
      ...makeQuestion('a', 2 / 3, { askedCount: 6 }),
      correctRate: 2 / 3,
    };
    expect(formatQuestionRate(question)).toBe('Верно **67%**, ответов: 6');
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
