// Чистая логика автопроверки работ — без Mongo (ADR-0202, дополнение 2026-12-15).
import type { AttemptAnswerDto } from '@xuanxue/shared';
import type { AttemptBlockRecord } from './exam-attempt.schema';
import type { ExamItemOptionRecord } from './exam-item.schema';
import {
  buildAutoCheck,
  scoreAttemptAutoCheck,
  type AttemptAutoScore,
} from './exam-stats-auto-check';

const OPTIONS: ExamItemOptionRecord[] = [
  { id: 'ok', text: 'верно', correct: true },
  { id: 'bad', text: 'неверно', correct: false },
];

function question(itemId: string, options: ExamItemOptionRecord[] = OPTIONS) {
  return { itemId, version: 1, kind: 'single' as const, prompt: 'q', options };
}

function attempt(questions: ReturnType<typeof question>[], answers: AttemptAnswerDto[]) {
  const blocks: AttemptBlockRecord[] = [{ id: 'b', title: 'Блок', questions }];
  return { blocks, answers };
}

function score(correct: number, optionQuestions: number): AttemptAutoScore {
  return { correct, optionQuestions };
}

describe('scoreAttemptAutoCheck', () => {
  it('все вопросы с вариантами верны — 100%', () => {
    const result = scoreAttemptAutoCheck(
      attempt(
        [question('a'), question('b')],
        [
          { itemId: 'a', optionIds: ['ok'] },
          { itemId: 'b', optionIds: ['ok'] },
        ],
      ),
    );

    expect(result).toEqual({ optionQuestions: 2, correct: 2 });
  });

  it('пропущенный вопрос и лишний вариант — неверные', () => {
    const result = scoreAttemptAutoCheck(
      attempt(
        [question('a'), question('b'), question('c')],
        [
          { itemId: 'a', optionIds: ['ok'] },
          { itemId: 'b', optionIds: ['ok', 'bad'] },
        ],
      ),
    );

    expect(result).toEqual({ optionQuestions: 3, correct: 1 });
  });

  it('вопрос без вариантов не в счёт; работа без вариантов — null', () => {
    const text = question('t', []);

    expect(
      scoreAttemptAutoCheck(
        attempt([text, question('a')], [{ itemId: 'a', optionIds: ['ok'] }]),
      ),
    ).toEqual({ optionQuestions: 1, correct: 1 });
    expect(scoreAttemptAutoCheck(attempt([text], []))).toBeNull();
  });
});

describe('buildAutoCheck', () => {
  it('нет работ — нет сводки, а не нули', () => {
    expect(buildAutoCheck([])).toBeUndefined();
  });

  it('границы корзин: ровно 75 и 50 — в верхнюю, 99% не «100%», меньше 25 — в нижнюю', () => {
    const result = buildAutoCheck([
      score(4, 4),
      score(99, 100),
      score(3, 4),
      score(1, 2),
      score(1, 4),
      score(24, 100),
      score(0, 3),
    ]);

    expect(result?.buckets).toEqual([
      { fromPercent: 100, count: 1 },
      { fromPercent: 75, count: 2 },
      { fromPercent: 50, count: 1 },
      { fromPercent: 25, count: 1 },
      { fromPercent: 0, count: 2 },
    ]);
    expect(result).toMatchObject({ worksCount: 7, perfectCount: 1 });
  });

  it('медиана доли — целые проценты, чётное число — среднее двух средних', () => {
    expect(
      buildAutoCheck([score(1, 3), score(2, 3), score(3, 3)])?.medianCorrectPercent,
    ).toBe(67);
    expect(buildAutoCheck([score(1, 2), score(2, 2)])?.medianCorrectPercent).toBe(75);
  });
});
