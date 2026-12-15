import { describe, expect, it } from 'vitest';
import { makeStats } from './examStatsFixtures';
import {
  formatEmptyNote,
  formatFacts,
  formatHeadline,
  NOTHING_STARTED_MESSAGE,
  NOTHING_SUBMITTED_MESSAGE,
} from './examStatsText';
import { formatDuration, formatReviewDuration } from './examStatsTiming';

describe('formatHeadline', () => {
  it('экзамен никто не начинал — главного числа нет, есть честная строка', () => {
    const stats = makeStats();
    expect(formatHeadline(stats)).toBeNull();
    expect(formatEmptyNote(stats)).toBe(NOTHING_STARTED_MESSAGE);
    expect(formatFacts(stats)).toEqual([]);
  });

  it('есть оценённые работы — «Сдали N из M»', () => {
    const stats = makeStats({
      startedStudents: 8,
      submittedStudents: 6,
      passedStudents: 4,
      outcomes: { passed: 4, failed: 1, needs_work: 1 },
    });
    expect(formatHeadline(stats)).toBe('Сдали **4 из 8** учеников');
    expect(formatEmptyNote(stats)).toBeNull();
  });

  it('оценённые есть, сдавших нет — «0 из M» остаётся фактом', () => {
    const stats = makeStats({
      startedStudents: 3,
      submittedStudents: 2,
      outcomes: { passed: 0, failed: 2, needs_work: 0 },
    });
    expect(formatHeadline(stats)).toBe('Сдали **0 из 3** учеников');
  });

  it('оценённых нет — главным становится «Сдали работу»', () => {
    const stats = makeStats({ startedStudents: 5, submittedStudents: 2 });
    expect(formatHeadline(stats)).toBe('Сдали работу **2 из 5** учеников');
  });

  it('начали, но никто не сдал — число начавших и пояснение', () => {
    const stats = makeStats({ startedStudents: 3 });
    expect(formatHeadline(stats)).toBe('Начали экзамен: **3** ученика');
    expect(formatEmptyNote(stats)).toBe(NOTHING_SUBMITTED_MESSAGE);
  });

  it.each([
    [1, '**1 из 1** ученика'],
    [2, '**1 из 2** учеников'],
    [5, '**1 из 5** учеников'],
    [11, '**1 из 11** учеников'],
    [21, '**1 из 21** ученика'],
  ])('склоняет учеников после «из»: %i', (started, expected) => {
    const stats = makeStats({ startedStudents: started, submittedStudents: 1 });
    expect(formatHeadline(stats)).toBe(`Сдали работу ${expected}`);
  });
});

describe('formatDuration и formatReviewDuration', () => {
  it.each([
    [0.2, 'меньше минуты'],
    [1, '~1 минуту'],
    [2, '~2 минуты'],
    [11, '~11 минут'],
    [21, '~21 минуту'],
    [59.6, '~1 ч'],
    [60, '~1 ч'],
    [95, '~1 ч 35 мин'],
  ])('минуты %f → %s', (minutes, expected) => {
    expect(formatDuration(minutes)).toBe(expected);
  });

  it.each([
    [0.5, '~30 минут'],
    [5, '~5 ч'],
    [47, '~47 ч'],
    [48, '~2 дня'],
    [72, '~3 дня'],
    [120, '~5 дней'],
    [264, '~11 дней'],
  ])('часы %f → %s', (hours, expected) => {
    expect(formatReviewDuration(hours)).toBe(expected);
  });
});

describe('formatFacts', () => {
  it('очередь: ждут проверки, в работе и закрытые временем — только ненулевые', () => {
    const stats = makeStats({
      startedStudents: 4,
      attempts: { inProgress: 1, awaitingReview: 2, graded: 0, expired: 0 },
    });
    expect(formatFacts(stats)).toEqual([
      'Ждут проверки: **2** работы',
      'В работе сейчас: **1**',
    ]);
    const expired = makeStats({
      startedStudents: 4,
      attempts: { inProgress: 0, awaitingReview: 0, graded: 0, expired: 5 },
    });
    expect(formatFacts(expired)).toEqual([
      'Закрылись по времени без кнопки «Сдать»: **5** работ',
    ]);
  });

  it('итоги проверки: три строки с процентами и числами, нулевой итог тоже', () => {
    const stats = makeStats({
      startedStudents: 9,
      outcomes: { passed: 6, failed: 0, needs_work: 3 },
    });
    expect(formatFacts(stats)).toEqual([
      'Итог «сдан»: **67%** (6 из 9)',
      'Итог «доработать»: **33%** (3 из 9)',
      'Итог «не сдан»: **0%** (0 из 9)',
    ]);
  });

  it('пересдачи: сколько и чем кончились, нулевые итоги не пишем', () => {
    const stats = makeStats({
      startedStudents: 9,
      retakes: { students: 2, lastOutcomes: { passed: 1, failed: 0, needs_work: 1 } },
    });
    expect(formatFacts(stats)).toEqual([
      'Пересдавали: **2 ученика**',
      'Чем кончилась пересдача: сдали **1**, на доработку **1**',
    ]);
    const noEnd = makeStats({
      startedStudents: 9,
      retakes: { students: 1, lastOutcomes: { passed: 0, failed: 0, needs_work: 0 } },
    });
    expect(formatFacts(noEnd)).toEqual(['Пересдавали: **1 ученик**']);
  });

  it('время: медианы с размером выборки, без медиан строк нет', () => {
    const stats = makeStats({
      startedStudents: 9,
      medianSolveMinutes: 12.4,
      solveSampleSize: 5,
      medianReviewHours: 30,
      reviewSampleSize: 1,
    });
    expect(formatFacts(stats)).toEqual([
      'Обычно решают за **~12 минут** (по 5 работам)',
      'Ответ учителя приходит за **~30 ч** (по 1 работе)',
    ]);
    expect(formatFacts(makeStats({ startedStudents: 9 }))).toEqual([]);
  });

  it('видео-ответы и объяснения выбора суммируются по вопросам', () => {
    const base = {
      kind: 'single',
      prompt: 'в',
      askedCount: 3,
      videoAnswerCount: 0,
    } as const;
    const stats = makeStats({
      startedStudents: 9,
      videoAnswerCount: 4,
      questions: [
        { ...base, itemId: 'a', reasonCount: 2, reasonAnsweredCount: 3 },
        { ...base, itemId: 'b', reasonCount: 1, reasonAnsweredCount: 2 },
        { ...base, itemId: 'c' },
      ],
    });
    expect(formatFacts(stats)).toEqual([
      'Видео-ответов прислали: **4**',
      'Объяснили выбор в **3 из 5** ответов',
    ]);
  });
});
