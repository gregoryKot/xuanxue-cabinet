// Чистая логика статистики экзамена — без Mongo и DI (CLAUDE.md «Тесты»).
import {
  EXAM_STATS_MONTHS_LIMIT,
  EXAM_STATS_QUESTIONS_LIMIT,
  type AttemptAnswerDto,
} from '@xuanxue/shared';
import { DateTime } from 'luxon';
import type { AttemptBlockRecord } from './exam-attempt.schema';
import {
  accumulateAttemptStats,
  emptyAccumulator,
  type AttemptStatsInput,
} from './exam-item-stats-accumulate';
import type { ExamItemOptionRecord } from './exam-item.schema';
import {
  computeExamStats,
  type ExamStatsAttempt,
  type ExamStatsGrading,
  type ExamStatsInput,
} from './exam-stats';
import type { ExamStatsBankItem } from './exam-stats-questions';
import { medianOf, submittedMonthKey } from './exam-stats-time';

const OPTIONS: ExamItemOptionRecord[] = [
  { id: 'ok', text: 'верно', correct: true },
  { id: 'bad1', text: 'ловушка', correct: false },
  { id: 'bad2', text: 'другое', correct: false },
];
const BANK_ITEM: ExamStatsBankItem = {
  id: 'i1',
  kind: 'single',
  prompt: 'Вопрос 1',
  options: OPTIONS,
};

function at(iso: string): Date {
  return DateTime.fromISO(iso, { zone: 'utc' }).toJSDate();
}

function attempt(over: Partial<ExamStatsAttempt> & { id: string }): ExamStatsAttempt {
  return {
    userId: 'u1',
    attemptNo: 1,
    status: 'submitted',
    startedAt: at('2026-09-01T10:00:00Z'),
    submittedAt: at('2026-09-01T10:30:00Z'),
    expired: false,
    ...over,
  };
}

function grading(
  attemptId: string,
  over: Partial<ExamStatsGrading> = {},
): ExamStatsGrading {
  return { attemptId, outcome: 'passed', gradedAt: at('2026-09-01T12:30:00Z'), ...over };
}

function snapshot(itemId: string, optionIds: string[]): AttemptStatsInput {
  const blocks: AttemptBlockRecord[] = [
    {
      id: 'b',
      title: 'Блок',
      questions: [{ itemId, version: 1, kind: 'single', prompt: 'q', options: OPTIONS }],
    },
  ];
  const answers: AttemptAnswerDto[] = [{ itemId, optionIds }];
  return { blocks, answers };
}

function input(over: Partial<ExamStatsInput> = {}): ExamStatsInput {
  return {
    examId: 'e1',
    attempts: [],
    gradings: [],
    accByItem: new Map(),
    items: new Map(),
    videoByItem: new Map(),
    autoScores: [],
    ...over,
  };
}

describe('computeExamStats', () => {
  it('экзамен без попыток — нули, пустые списки, медиан нет, без NaN', () => {
    const stats = computeExamStats(input());

    expect(stats).toEqual({
      examId: 'e1',
      startedStudents: 0,
      submittedStudents: 0,
      passedStudents: 0,
      attempts: { inProgress: 0, awaitingReview: 0, graded: 0, expired: 0 },
      outcomes: { passed: 0, failed: 0, needs_work: 0 },
      retakes: { students: 0, lastOutcomes: { passed: 0, failed: 0, needs_work: 0 } },
      solveSampleSize: 0,
      reviewSampleSize: 0,
      videoAnswerCount: 0,
      questions: [],
      months: [],
    });
    expect('autoCheck' in stats).toBe(false);
    expect('medianSolveMinutes' in stats).toBe(false);
    expect('medianReviewHours' in stats).toBe(false);
  });

  it('счётчики попыток и учеников: ученики считаются по уникальному userId', () => {
    const stats = computeExamStats(
      input({
        attempts: [
          attempt({ id: 'a1', userId: 'u1', status: 'graded' }),
          attempt({ id: 'a2', userId: 'u1', attemptNo: 2, status: 'submitted' }),
          attempt({
            id: 'a3',
            userId: 'u2',
            status: 'in_progress',
            submittedAt: undefined,
          }),
          attempt({ id: 'a4', userId: 'u3', status: 'submitted', expired: true }),
        ],
        gradings: [grading('a1')],
      }),
    );

    expect(stats.startedStudents).toBe(3);
    expect(stats.submittedStudents).toBe(2);
    expect(stats.passedStudents).toBe(1);
    expect(stats.attempts).toEqual({
      inProgress: 1,
      awaitingReview: 2,
      graded: 1,
      expired: 1,
    });
    expect(stats.outcomes).toEqual({ passed: 1, failed: 0, needs_work: 0 });
  });

  it('медиана решения: нечётное число — средняя, чётное — среднее двух, округление до минут', () => {
    const at10 = at('2026-09-01T10:00:00Z');
    const mk = (id: string, minutes: number): ExamStatsAttempt =>
      attempt({
        id,
        startedAt: at10,
        submittedAt: DateTime.fromJSDate(at10).plus({ minutes }).toJSDate(),
      });

    const odd = computeExamStats(
      input({ attempts: [mk('a', 10), mk('b', 50), mk('c', 20)] }),
    );
    expect(odd.medianSolveMinutes).toBe(20);
    expect(odd.solveSampleSize).toBe(3);

    const even = computeExamStats(input({ attempts: [mk('a', 10), mk('b', 21)] }));
    expect(even.medianSolveMinutes).toBe(16); // 15.5 → 16
  });

  it('работа, закрытая временем, и кривой интервал не попадают в медиану решения', () => {
    const stats = computeExamStats(
      input({
        attempts: [
          attempt({ id: 'a1' }),
          attempt({ id: 'a2', expired: true, userId: 'u2' }),
          attempt({
            id: 'a3',
            userId: 'u3',
            submittedAt: at('2026-09-01T09:00:00Z'), // раньше старта
          }),
        ],
      }),
    );

    expect(stats.medianSolveMinutes).toBe(30);
    expect(stats.solveSampleSize).toBe(1);
    expect(stats.attempts.expired).toBe(1);
  });

  it('время до ответа учителя — по gradedAt оценки, шаг 0.1 часа; оценка без попытки не роняет подсчёт', () => {
    const stats = computeExamStats(
      input({
        attempts: [attempt({ id: 'a1', status: 'graded' })],
        gradings: [
          grading('a1', { gradedAt: at('2026-09-01T11:48:00Z') }), // 1.3 часа после сдачи в 10:30
          grading('ghost'),
        ],
      }),
    );

    expect(stats.medianReviewHours).toBe(1.3);
    expect(stats.reviewSampleSize).toBe(1);
    expect(stats.outcomes.passed).toBe(2);
  });

  it('пересдачи: ученики с 2+ сданными, итог — последней оценённой по номеру', () => {
    const stats = computeExamStats(
      input({
        attempts: [
          attempt({ id: 'a1', userId: 'u1', attemptNo: 1, status: 'graded' }),
          attempt({ id: 'a2', userId: 'u1', attemptNo: 2, status: 'graded' }),
          attempt({ id: 'a3', userId: 'u1', attemptNo: 3, status: 'submitted' }),
          attempt({ id: 'a4', userId: 'u2', status: 'graded' }),
        ],
        gradings: [
          grading('a1', { outcome: 'failed' }),
          grading('a2', { outcome: 'passed' }),
          grading('a4', { outcome: 'failed' }),
        ],
      }),
    );

    expect(stats.retakes).toEqual({
      students: 1,
      lastOutcomes: { passed: 1, failed: 0, needs_work: 0 },
    });
  });

  it('вопросы: ловушка, доля, видео; трудные сначала, без доли в конце; вопрос не из банка пропущен', () => {
    const acc = accumulateAttemptStats([
      snapshot('i1', ['bad1']),
      snapshot('i1', ['bad1']),
      snapshot('i1', ['bad2']),
      snapshot('i1', ['ok']),
      snapshot('i2', ['ok']),
      snapshot('gone', ['ok']),
    ]);
    const easy: ExamStatsBankItem = { ...BANK_ITEM, id: 'i2', prompt: 'Лёгкий' };
    const text: ExamStatsBankItem = {
      id: 'i3',
      kind: 'text',
      prompt: 'Текст',
      options: [],
    };

    // Вопрос без вариантов: спросили 5 раз, «верно» не определено.
    const textAcc = { ...emptyAccumulator(), askedCount: 5 };

    const stats = computeExamStats(
      input({
        accByItem: new Map([...acc, ['i3', textAcc]]),
        items: new Map([
          ['i1', BANK_ITEM],
          ['i2', easy],
          ['i3', text],
        ]),
        videoByItem: new Map([['i1', 2]]),
      }),
    );

    expect(stats.questions.map((q) => q.itemId)).toEqual(['i1', 'i2', 'i3']);
    expect(stats.questions[0]).toMatchObject({
      prompt: 'Вопрос 1',
      askedCount: 4,
      correctRate: 0.25,
      trap: { text: 'ловушка', chosenCount: 2 },
      videoAnswerCount: 2,
    });
    expect(stats.questions[1]?.trap).toBeUndefined();
    expect(stats.questions[2]).not.toHaveProperty('correctRate');
    expect(stats.videoAnswerCount).toBe(2);
  });

  it('вопрос без доли раньше в накопителе всё равно уходит в конец; ловушка с картинкой; объяснения выбора', () => {
    const withImage: ExamItemOptionRecord[] = [
      { id: 'ok', text: 'верно', correct: true },
      { id: 'bad1', text: '', correct: false, imageId: 'img1' },
    ];
    const reasonItem: ExamStatsBankItem = {
      ...BANK_ITEM,
      options: withImage,
      askReason: true,
    };
    const acc = accumulateAttemptStats([
      {
        ...snapshot('i1', ['bad1']),
        answers: [{ itemId: 'i1', optionIds: ['bad1'], text: 'потому что' }],
      },
      snapshot('i1', ['ok']),
    ]);
    const text: ExamStatsBankItem = {
      id: 'i3',
      kind: 'text',
      prompt: 'Текст',
      options: [],
    };

    const stats = computeExamStats(
      input({
        accByItem: new Map([['i3', { ...emptyAccumulator(), askedCount: 1 }], ...acc]),
        items: new Map([
          ['i1', reasonItem],
          ['i3', text],
        ]),
      }),
    );

    expect(stats.questions.map((q) => q.itemId)).toEqual(['i1', 'i3']);
    expect(stats.questions[0]).toMatchObject({
      trap: { text: '', chosenCount: 1, imageId: 'img1' },
      reasonCount: 1,
      reasonAnsweredCount: 2,
    });
    expect(stats.questions[1]).not.toHaveProperty('reasonCount');
  });

  it('сданная работа без submittedAt и оценка раньше сдачи не ломают месяцы и время ответа', () => {
    const stats = computeExamStats(
      input({
        attempts: [
          attempt({ id: 'a1', status: 'graded', submittedAt: undefined }),
          attempt({ id: 'a2', userId: 'u2', status: 'graded' }),
        ],
        gradings: [
          grading('a1', { outcome: 'failed' }),
          // Оценка «раньше сдачи» — кривые данные, в медиану не идёт.
          grading('a2', { outcome: 'failed', gradedAt: at('2026-09-01T09:00:00Z') }),
        ],
      }),
    );

    expect(stats.months).toHaveLength(1);
    expect(stats.reviewSampleSize).toBe(0);
    expect(stats.passedStudents).toBe(0);
    expect(stats.outcomes.failed).toBe(2);
  });

  it('вопросов больше лимита — режем до EXAM_STATS_QUESTIONS_LIMIT', () => {
    const total = EXAM_STATS_QUESTIONS_LIMIT + 5;
    const ids = Array.from({ length: total }, (_, i) => `q${i}`);
    const stats = computeExamStats(
      input({
        accByItem: accumulateAttemptStats(ids.map((id) => snapshot(id, ['ok']))),
        items: new Map(ids.map((id) => [id, { ...BANK_ITEM, id }])),
      }),
    );

    expect(stats.questions).toHaveLength(EXAM_STATS_QUESTIONS_LIMIT);
  });

  it('месяцы: граница по поясу школы, старые сначала, не больше лимита', () => {
    // 22:30 UTC 31 октября — в Израиле уже 1 ноября (зима, UTC+2).
    expect(submittedMonthKey(at('2026-10-31T22:30:00Z'))).toBe('2026-11');
    // 21:30 UTC 31 октября — ещё 31 октября; переход на зимнее время 25.10.2026.
    expect(submittedMonthKey(at('2026-10-31T21:30:00Z'))).toBe('2026-10');
    // Лето (UTC+3): 21:30 UTC 30 апреля — уже 1 мая.
    expect(submittedMonthKey(at('2026-04-30T21:30:00Z'))).toBe('2026-05');

    const attempts = Array.from({ length: EXAM_STATS_MONTHS_LIMIT + 2 }, (_, i) =>
      attempt({
        id: `a${i}`,
        userId: `u${i}`,
        submittedAt: DateTime.utc(2025, 1, 15).plus({ months: i }).toJSDate(),
      }),
    );
    const stats = computeExamStats(input({ attempts }));

    expect(stats.months).toHaveLength(EXAM_STATS_MONTHS_LIMIT);
    expect(stats.months[0]?.month).toBe('2025-03');
    expect(stats.months.at(-1)?.month).toBe('2026-02');

    const border = computeExamStats(
      input({
        attempts: [
          attempt({ id: 'x', submittedAt: at('2026-10-31T22:30:00Z') }),
          attempt({ id: 'y', userId: 'u2', submittedAt: at('2026-10-31T21:30:00Z') }),
        ],
      }),
    );
    expect(border.months).toEqual([
      { month: '2026-10', submittedCount: 1 },
      { month: '2026-11', submittedCount: 1 },
    ]);
  });
});

describe('medianOf', () => {
  it('пусто — undefined, одно значение — оно же', () => {
    expect(medianOf([])).toBeUndefined();
    expect(medianOf([7])).toBe(7);
    expect(medianOf([4, 1, 9])).toBe(4);
    expect(medianOf([4, 1, 9, 2])).toBe(3);
  });
});

describe('computeExamStats: автопроверка', () => {
  it('кладёт сводку в ответ только когда есть работы с вариантами', () => {
    const stats = computeExamStats(
      input({ autoScores: [{ optionQuestions: 2, correct: 2 }] }),
    );

    expect(stats.autoCheck).toMatchObject({ worksCount: 1, perfectCount: 1 });
  });
});
