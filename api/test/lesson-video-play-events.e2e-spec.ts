// e2e счётчиков воспроизведения записей (ADR-0205): вошедший сообщает по id видео, зритель
// без входа — по токену ссылки. Право — как у просмотра; чужому и без права — 404 с тем же
// телом, что у остальных адресов. Счётчики читаем из базы: запись → чтение.
import { getModelToken } from '@nestjs/mongoose';
import request from 'supertest';
import type { Model } from 'mongoose';
import { LessonVideoRecord } from '../src/lesson-videos/lesson-video.schema';
import type { TestApp } from './e2e-support/create-app';
import { sessionCookieFor, withCsrf } from './e2e-support/http';
import {
  bootPublicRecordingApp,
  createPublicRecordingHelpers,
  MISSING_TOKEN,
  NOT_FOUND_BODY,
} from './e2e-support/public-recordings-fixtures';

const STARTED = { kind: 'started', firstFrameMs: 1800 };

describe('Счётчики воспроизведения записи (e2e, ADR-0205)', () => {
  let testApp: TestApp;
  const h = createPublicRecordingHelpers(() => testApp);
  const { server, uploadReady, staffRequest, sharedRecording, notFoundBody } = h;

  beforeAll(async () => {
    testApp = await bootPublicRecordingApp();
  }, 60_000);

  afterAll(async () => {
    await testApp.close();
  });

  afterEach(h.clearLessons);

  function videos(): Model<LessonVideoRecord> {
    return testApp.app.get(getModelToken(LessonVideoRecord.name), { strict: false });
  }

  async function counters(id: string) {
    const doc = await videos()
      .findById(id, 'plays playFailures firstFrameMsTotal firstFrameSamples')
      .lean();
    return {
      plays: doc?.plays ?? 0,
      playFailures: doc?.playFailures ?? 0,
      firstFrameMsTotal: doc?.firstFrameMsTotal ?? 0,
      firstFrameSamples: doc?.firstFrameSamples ?? 0,
    };
  }

  function post(path: string, cookie: string | undefined, body: unknown): request.Test {
    const req = withCsrf(request(server()).post(path));
    return (cookie ? req.set('Cookie', cookie) : req).send(body as object);
  }

  function userEvent(id: string, cookie: string | undefined, body: unknown) {
    return post(`/api/lesson-videos/${id}/play-events`, cookie, body);
  }

  function publicEvent(token: string, body: unknown) {
    return post(`/api/public/recordings/${token}/play-events`, undefined, body);
  }

  it('ученик, смотрящий запись занятия, и учитель: 204 без тела, счётчики растут', async () => {
    const teacher = await sessionCookieFor(testApp.app, ['teacher']);
    const student = await sessionCookieFor(testApp.app, []);
    const { videoId } = await sharedRecording(teacher);

    const started = await userEvent(videoId, student, STARTED);
    const failed = await userEvent(videoId, teacher, { kind: 'failed' });

    expect([started.status, failed.status]).toEqual([204, 204]);
    expect(started.text).toBe('');
    expect(await counters(videoId)).toEqual({
      plays: 1,
      playFailures: 1,
      firstFrameMsTotal: 1800,
      firstFrameSamples: 1,
    });
  });

  it('право как у просмотра: гость — 401, ученик без привязанного видео — 404, чужой id — 404', async () => {
    const teacher = await sessionCookieFor(testApp.app, ['teacher']);
    const student = await sessionCookieFor(testApp.app, []);
    const looseId = await uploadReady(teacher);
    const { videoId } = await sharedRecording(teacher);

    expect((await userEvent(videoId, undefined, STARTED)).status).toBe(401);
    expect((await userEvent(looseId, student, STARTED)).status).toBe(404);
    expect((await userEvent('507f1f77bcf86cd799439011', student, STARTED)).status).toBe(
      404,
    );
    expect((await userEvent(looseId, teacher, STARTED)).status).toBe(204);

    expect(await counters(looseId)).toMatchObject({ plays: 1 });
    expect(await counters(videoId)).toMatchObject({ plays: 0 });
  });

  it('кривое тело — 400 и счётчик не тронут; время сверх границы обрезается', async () => {
    const teacher = await sessionCookieFor(testApp.app, ['teacher']);
    const { videoId } = await sharedRecording(teacher);

    for (const body of [
      {},
      { kind: 'started' },
      { kind: 'x' },
      { kind: 'started', firstFrameMs: -1 },
    ]) {
      expect((await userEvent(videoId, teacher, body)).status).toBe(400);
    }
    await userEvent(videoId, teacher, { kind: 'started', firstFrameMs: 9_999_999 });

    expect(await counters(videoId)).toMatchObject({
      plays: 1,
      firstFrameMsTotal: 120_000,
    });
  });

  it('по ссылке: зритель без входа считается отдельно от «по ссылке смотрели»', async () => {
    const teacher = await sessionCookieFor(testApp.app, ['teacher']);
    const { link, videoId } = await sharedRecording(teacher);

    expect((await publicEvent(link.token, STARTED)).status).toBe(204);
    expect((await publicEvent(link.token, { kind: 'failed' })).status).toBe(204);

    expect(await counters(videoId)).toMatchObject({ plays: 1, playFailures: 1 });
    // `views` — другое число («по ссылке смотрели», ADR-0204): события его не трогают.
    expect((await h.state(teacher, videoId)).views).toBe(0);
  });

  it('по ссылке без x-requested-with — 403; любой отказ по токену — один и тот же 404', async () => {
    const teacher = await sessionCookieFor(testApp.app, ['teacher']);
    const { link, videoId } = await sharedRecording(teacher);
    const noHeader = await request(server())
      .post(`/api/public/recordings/${link.token}/play-events`)
      .send(STARTED);
    expect(noHeader.status).toBe(403);

    await staffRequest(teacher, 'delete', videoId);
    const refusals = [
      await publicEvent(MISSING_TOKEN, STARTED),
      await publicEvent('мусор', STARTED),
      await publicEvent(link.token, STARTED), // закрытая ссылка
    ];

    for (const res of refusals) expect(notFoundBody(res)).toEqual(NOT_FOUND_BODY);
    expect(await counters(videoId)).toMatchObject({ plays: 0, playFailures: 0 });
  });
});
