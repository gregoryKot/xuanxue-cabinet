// Против настоящей Mongo (mongodb-memory-server, CLAUDE.md «Тесты»): фильтр по
// examId, снимок попытки, видео-ответы — запросы, которые мок модели пропустил
// бы. Попытки собираются настоящим потоком сервисов (start/save/submit/grade).
import { Logger } from '@nestjs/common';
import { DateTime } from 'luxon';
import { Types } from 'mongoose';
import { AnswerVideoStatsService } from '../answer-videos/answer-video-stats.service';
import { ATTEMPT_STATS_CURSOR_OPTIONS } from './exam-attempt-stats-row';
import {
  AUTHOR_ID,
  USER_A,
  USER_B,
  clearAttemptsTest,
  setupAttemptsTest,
  type AttemptsTestContext,
} from './exam-attempts.test-support';
import { ExamStatsService } from './exam-stats.service';

const NOW = DateTime.utc(2026, 9, 14, 9, 0, 0);

describe('ExamStatsService', () => {
  let ctx: AttemptsTestContext;
  let service: ExamStatsService;

  beforeAll(async () => {
    ctx = await setupAttemptsTest();
    service = new ExamStatsService(
      ctx.attemptModel,
      ctx.gradingModel,
      ctx.itemModel,
      ctx.examsService,
      new AnswerVideoStatsService(ctx.answerVideoModel),
    );
  }, 60_000);

  afterAll(async () => {
    await ctx.memory.stop();
  });

  afterEach(async () => {
    await clearAttemptsTest(ctx);
  });

  async function createItem(prompt = 'Сколько форм в базовом комплексе?') {
    const created = await ctx.examItemsService.create(
      {
        kind: 'single',
        prompt,
        options: [
          { text: 'пять', correct: true },
          { text: 'три', correct: false },
        ],
      },
      AUTHOR_ID,
    );
    const correct = created.options.find((o) => o.correct)?.id ?? '';
    const wrong = created.options.find((o) => !o.correct)?.id ?? '';
    return { itemId: created.id, correct, wrong };
  }

  async function createExam(itemId: string): Promise<string> {
    const exam = await ctx.examsService.create(
      { title: 'Экзамен', blocks: [{ itemIds: [itemId] }], attemptsAllowed: 2 },
      AUTHOR_ID,
    );
    await ctx.examsService.update(exam.id, { status: 'published' }, NOW);
    return exam.id;
  }

  async function submit(
    examId: string,
    userId: string,
    itemId: string,
    optionIds: string[],
    at = NOW,
  ): Promise<string> {
    const started = await ctx.service.start(examId, userId, at);
    await ctx.service.saveAnswers(
      started.id,
      userId,
      { answers: [{ itemId, optionIds }] },
      at,
    );
    await ctx.service.submit(started.id, userId, at.plus({ minutes: 20 }));
    return started.id;
  }

  async function addVideo(
    attemptId: string,
    itemId: string,
    status: 'ready' | 'uploading',
  ): Promise<void> {
    await ctx.answerVideoModel.create({
      userId: new Types.ObjectId(USER_A),
      attemptId: new Types.ObjectId(attemptId),
      itemId: new Types.ObjectId(itemId),
      key: `answer-videos/${new Types.ObjectId().toString()}`,
      sizeBytes: 10,
      fingerprint: '10:1',
      status,
    });
  }

  it('экзамен без попыток — честные нули без NaN', async () => {
    const { itemId } = await createItem();
    const examId = await createExam(itemId);

    const stats = await service.getStats(examId);

    expect(stats).toMatchObject({
      examId,
      startedStudents: 0,
      submittedStudents: 0,
      solveSampleSize: 0,
      questions: [],
      months: [],
    });
    expect(stats.medianSolveMinutes).toBeUndefined();
  });

  it('работа в процессе считается в учениках, но не в вопросах; битая попытка пропускается с логом', async () => {
    const { itemId, correct } = await createItem();
    const examId = await createExam(itemId);
    const broken = await submit(examId, USER_A, itemId, [correct]);
    await ctx.service.start(examId, USER_B, NOW);
    await ctx.attemptModel.updateOne(
      { _id: broken },
      { $set: { blocks: 'не blob и не массив' } },
    );
    const errorLog = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);

    const stats = await service.getStats(examId);

    expect(stats.startedStudents).toBe(2);
    expect(stats.submittedStudents).toBe(1);
    expect(stats.attempts.inProgress).toBe(1);
    expect(stats.questions).toEqual([]);
    expect(errorLog).toHaveBeenCalledTimes(1);
    errorLog.mockRestore();
  });

  it('несуществующий, кривой и удалённый экзамен — 404 как у остальных ручек', async () => {
    const { itemId } = await createItem();
    const examId = await createExam(itemId);
    await ctx.examsService.remove(examId, NOW);

    await expect(service.getStats(examId)).rejects.toThrow('Экзамен не найден');
    await expect(service.getStats(new Types.ObjectId().toString())).rejects.toThrow(
      'Экзамен не найден',
    );
    await expect(service.getStats('не-id')).rejects.toThrow('Экзамен не найден');
  });

  it('считает только попытки этого экзамена', async () => {
    const mine = await createItem('Мой вопрос');
    const other = await createItem('Чужой вопрос');
    const examId = await createExam(mine.itemId);
    const otherExamId = await createExam(other.itemId);
    await submit(examId, USER_A, mine.itemId, [mine.correct]);
    await submit(otherExamId, USER_B, other.itemId, [other.wrong]);

    const stats = await service.getStats(examId);

    expect(stats.startedStudents).toBe(1);
    expect(stats.questions.map((q) => q.itemId)).toEqual([mine.itemId]);
    expect(stats.questions[0]).toMatchObject({ askedCount: 1, correctRate: 1 });
  });

  it('«верно» — по снимку попытки: правка correct после сдачи долю не меняет', async () => {
    const { itemId, correct, wrong } = await createItem();
    const examId = await createExam(itemId);
    await submit(examId, USER_A, itemId, [correct]);
    await ctx.examItemsService.update(
      itemId,
      {
        options: [
          { text: 'пять', correct: false },
          { text: 'три', correct: true },
        ],
      },
      NOW,
    );

    const stats = await service.getStats(examId);

    expect(stats.questions[0]?.correctRate).toBe(1);
    expect(wrong).not.toBe('');
  });

  it('оценка, ловушка, пересдача и время до ответа читаются «записал → увидел»', async () => {
    const { itemId, correct, wrong } = await createItem();
    const examId = await createExam(itemId);
    const first = await submit(examId, USER_A, itemId, [wrong]);
    await ctx.gradingsService.grade(
      first,
      AUTHOR_ID,
      { outcome: 'failed' },
      NOW.plus({ hours: 3 }),
    );
    const second = await submit(examId, USER_A, itemId, [correct], NOW.plus({ days: 1 }));
    await ctx.gradingsService.grade(
      second,
      AUTHOR_ID,
      { outcome: 'passed' },
      NOW.plus({ days: 1, hours: 2 }),
    );

    const stats = await service.getStats(examId);

    expect(stats.submittedStudents).toBe(1);
    expect(stats.passedStudents).toBe(1);
    expect(stats.outcomes).toEqual({ passed: 1, failed: 1, needs_work: 0 });
    expect(stats.retakes).toEqual({
      students: 1,
      lastOutcomes: { passed: 1, failed: 0, needs_work: 0 },
    });
    expect(stats.medianSolveMinutes).toBe(20);
    // Сдача в 09:20, оценка в 12:00 и на следующий день 11:00 — 2.7 и 1.7 часа.
    expect(stats.medianReviewHours).toBe(2.2);
    expect(stats.questions[0]?.trap).toMatchObject({ text: 'три', chosenCount: 1 });
  });

  it('видео-ответы: только ready и только попыток этого экзамена', async () => {
    const mine = await createItem('Мой');
    const other = await createItem('Чужой');
    const examId = await createExam(mine.itemId);
    const otherExamId = await createExam(other.itemId);
    const attempt = await submit(examId, USER_A, mine.itemId, [mine.correct]);
    const otherAttempt = await submit(otherExamId, USER_B, other.itemId, [other.wrong]);
    await addVideo(attempt, mine.itemId, 'ready');
    await addVideo(attempt, mine.itemId, 'uploading');
    await addVideo(otherAttempt, other.itemId, 'ready');

    const stats = await service.getStats(examId);

    expect(stats.videoAnswerCount).toBe(1);
    expect(stats.questions[0]?.videoAnswerCount).toBe(1);
  });

  it('курсор идёт с потаймаутом на итерацию, параметры доходят до драйвера', async () => {
    const { itemId, correct } = await createItem();
    const examId = await createExam(itemId);
    await submit(examId, USER_A, itemId, [correct]);
    const spy = jest.spyOn(ctx.attemptModel.collection, 'find');
    try {
      await service.getStats(examId);
      expect(spy.mock.calls[0]?.[1]).toMatchObject(ATTEMPT_STATS_CURSOR_OPTIONS);
    } finally {
      spy.mockRestore();
    }
  });

  it('автопроверка: работа без ошибок и работа с ошибкой — «записал → увидел»', async () => {
    const { itemId, correct, wrong } = await createItem();
    const examId = await createExam(itemId);
    await submit(examId, USER_A, itemId, [correct]);
    await submit(examId, USER_B, itemId, [wrong]);

    const stats = await service.getStats(examId);

    expect(stats.autoCheck).toEqual({
      worksCount: 2,
      perfectCount: 1,
      medianCorrectPercent: 50,
      buckets: [
        { fromPercent: 100, count: 1 },
        { fromPercent: 75, count: 0 },
        { fromPercent: 50, count: 0 },
        { fromPercent: 25, count: 0 },
        { fromPercent: 0, count: 1 },
      ],
    });
  });

  it('работа в процессе в автопроверку не входит', async () => {
    const { itemId } = await createItem();
    const examId = await createExam(itemId);
    await ctx.service.start(examId, USER_A, NOW);

    const stats = await service.getStats(examId);

    expect('autoCheck' in stats).toBe(false);
  });
});
