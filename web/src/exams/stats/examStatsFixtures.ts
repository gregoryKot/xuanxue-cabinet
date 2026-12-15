// Заготовки DTO статистики для тестов раздела: пустой ответ и фабрика вопроса.
import type { ExamStatsDto, ExamStatsQuestionDto } from '@xuanxue/shared';

export function makeStats(overrides: Partial<ExamStatsDto> = {}): ExamStatsDto {
  return {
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
    ...overrides,
  };
}

export function makeQuestion(
  itemId: string,
  correctRate: number | undefined,
  overrides: Partial<ExamStatsQuestionDto> = {},
): ExamStatsQuestionDto {
  return {
    itemId,
    kind: 'single',
    prompt: `Вопрос ${itemId}`,
    askedCount: 5,
    videoAnswerCount: 0,
    ...(correctRate === undefined ? {} : { correctRate }),
    ...overrides,
  };
}
