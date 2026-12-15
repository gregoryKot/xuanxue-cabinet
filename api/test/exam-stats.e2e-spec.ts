// e2e на статистику экзамена (`GET /exams/:id/stats`, ADR-0202). Настоящий
// AppModule на MongoMemoryServer — те же гвард/пайпы/фильтры, что видит
// браузер. Доступ по роли, не по владельцу (ADR-0010): штат видит агрегаты
// любого экзамена школы, ученик — ничего. Отдельный файл: exams.e2e-spec.ts
// на потолке файлового храповика (CLAUDE.md «Файлы»).
import type { AttemptAnswerDto, ExamAttemptDto, ExamStatsDto } from '@xuanxue/shared';
import request from 'supertest';
import { createTestApp, type TestApp } from './e2e-support/create-app';
import { createExamAttemptsTestHelpers } from './e2e-support/exam-attempts-fixtures';
import { withCsrf } from './e2e-support/http';

// Поля, которых в агрегате быть не должно ни на каком уровне вложенности:
// кто именно ответил и что именно написал — не для сводки (SECURITY, PII).
const FORBIDDEN_KEYS = ['userId', 'userName', 'name', 'answers', 'text', 'comment'];

function collectKeys(value: unknown, into: Set<string> = new Set()): Set<string> {
  if (Array.isArray(value)) {
    for (const entry of value) collectKeys(entry, into);
  } else if (value !== null && typeof value === 'object') {
    for (const [key, nested] of Object.entries(value)) {
      into.add(key);
      collectKeys(nested, into);
    }
  }
  return into;
}

describe('Exam stats (e2e)', () => {
  let testApp: TestApp;
  const helpers = createExamAttemptsTestHelpers(() => testApp);

  beforeAll(async () => {
    testApp = await createTestApp();
  }, 60_000);

  afterAll(async () => {
    await testApp.close();
  });

  async function submitAnswer(
    examId: string,
    answer: AttemptAnswerDto,
    studentCookie: string,
  ): Promise<void> {
    const started = await withCsrf(
      request(helpers.server()).post(`/api/exams/${examId}/attempts`),
    ).set('Cookie', studentCookie);
    const attemptId = (started.body as ExamAttemptDto).id;
    await withCsrf(request(helpers.server()).patch(`/api/attempts/${attemptId}/answers`))
      .set('Cookie', studentCookie)
      .send({ answers: [answer] });
    await withCsrf(
      request(helpers.server()).post(`/api/attempts/${attemptId}/submit`),
    ).set('Cookie', studentCookie);
  }

  function getStats(examId: string, cookie?: string): request.Test {
    const req = request(helpers.server()).get(`/api/exams/${examId}/stats`);
    return cookie ? req.set('Cookie', cookie) : req;
  }

  it('без сессии — 401', async () => {
    const teacher = await helpers.sessionFor(['teacher']);
    const { examId } = await helpers.createPublishedExam(teacher);

    const res = await getStats(examId);

    expect(res.status).toBe(401);
  });

  it('ученик — 403', async () => {
    const teacher = await helpers.sessionFor(['teacher']);
    const { examId } = await helpers.createPublishedExam(teacher);

    const res = await getStats(examId, await helpers.sessionFor([]));

    expect(res.status).toBe(403);
  });

  it('несуществующий и кривой id — 404', async () => {
    const teacher = await helpers.sessionFor(['teacher']);

    const missing = await getStats('507f1f77bcf86cd7994390ff', teacher);
    const broken = await getStats('не-id', teacher);

    expect(missing.status).toBe(404);
    expect(broken.status).toBe(404);
  });

  it('удалённый экзамен — 404', async () => {
    const teacher = await helpers.sessionFor(['teacher']);
    const { examId } = await helpers.createPublishedExam(teacher);
    await withCsrf(request(helpers.server()).delete(`/api/exams/${examId}`)).set(
      'Cookie',
      teacher,
    );

    const res = await getStats(examId, teacher);

    expect(res.status).toBe(404);
  });

  it('учитель: агрегаты своего экзамена, чужие попытки не попадают, ответ без PII', async () => {
    const teacher = await helpers.sessionFor(['teacher']);
    const mine = await helpers.createPublishedExam(teacher);
    const other = await helpers.createPublishedExam(teacher);
    const [correctId, wrongId] = mine.optionIds;
    const [otherCorrectId] = other.optionIds;
    if (!correctId || !wrongId || !otherCorrectId) throw new Error('варианты не созданы');

    await submitAnswer(
      mine.examId,
      { itemId: mine.itemId, optionIds: [correctId] },
      await helpers.sessionFor([]),
    );
    await submitAnswer(
      mine.examId,
      { itemId: mine.itemId, optionIds: [wrongId], text: 'секретное объяснение' },
      await helpers.sessionFor([]),
    );
    await submitAnswer(
      other.examId,
      { itemId: other.itemId, optionIds: [otherCorrectId] },
      await helpers.sessionFor([]),
    );

    const res = await getStats(mine.examId, teacher);

    expect(res.status).toBe(200);
    const stats = res.body as ExamStatsDto;
    expect(stats).toMatchObject({
      examId: mine.examId,
      startedStudents: 2,
      submittedStudents: 2,
      attempts: { inProgress: 0, awaitingReview: 2, graded: 0, expired: 0 },
    });
    expect(stats.questions).toHaveLength(1);
    expect(stats.questions[0]).toMatchObject({
      itemId: mine.itemId,
      askedCount: 2,
      correctRate: 0.5,
      trap: { text: 'три', chosenCount: 1 },
    });

    const keys = collectKeys(res.body);
    for (const forbidden of FORBIDDEN_KEYS) {
      // `text` допустим только внутри ловушки — это текст неверного варианта
      // из банка вопросов, а не ответ ученика.
      if (forbidden === 'text') continue;
      expect(keys.has(forbidden)).toBe(false);
    }
    expect(JSON.stringify(res.body)).not.toContain('секретное объяснение');
  });
});
