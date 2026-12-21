// Лимит сообщений плеера у вошедшего (ADR-0205): без него один ученик циклом раздул бы
// число запусков и среднее время первого кадра. Бакет — по сессии, не по общему адресу.
import request from 'supertest';
import type { ApiErrorBody } from '@xuanxue/shared';
import type { TestApp } from './e2e-support/create-app';
import { sessionCookieFor, withCsrf } from './e2e-support/http';
import {
  bootPublicRecordingApp,
  createPublicRecordingHelpers,
} from './e2e-support/public-recordings-fixtures';

const PLAY_EVENTS_PER_MINUTE = 10;

describe('Лимит сообщений плеера у вошедшего (e2e, ADR-0205)', () => {
  let testApp: TestApp;
  const h = createPublicRecordingHelpers(() => testApp);

  beforeAll(async () => {
    testApp = await bootPublicRecordingApp();
  }, 60_000);

  afterAll(async () => {
    await testApp.close();
  });

  afterEach(h.clearLessons);

  it('11-е сообщение за минуту от одной сессии — 429 в конверте', async () => {
    const teacher = await sessionCookieFor(testApp.app, ['teacher']);
    const student = await sessionCookieFor(testApp.app, []);
    const { videoId } = await h.sharedRecording(teacher);
    const send = () =>
      withCsrf(request(h.server()).post(`/api/lesson-videos/${videoId}/play-events`))
        .set('Cookie', student)
        .send({ kind: 'started', firstFrameMs: 100 });

    for (let attempt = 0; attempt < PLAY_EVENTS_PER_MINUTE; attempt += 1) {
      expect((await send()).status).toBe(204);
    }
    const res = await send();

    expect(res.status).toBe(429);
    expect((res.body as ApiErrorBody).code).toBe('rate_limited');
  });
});
