// e2e записи занятия по ссылке без входа (ADR-0204), сторона зрителя: человек без сессии
// смотрит по токену. Любой отказ — один и тот же 404 с одним телом (SECURITY §3).
// Выдача и закрытие ссылки штатом — public-recordings-share.e2e-spec.ts.
import request from 'supertest';
import type { LessonVideoShareLinkDto, PublicRecordingDto } from '@xuanxue/shared';
import {
  PUBLIC_RECORDING_TOKEN_PATTERN,
  VIDEO_POSTER_NOT_FOUND_MESSAGE,
} from '@xuanxue/shared';
import type { TestApp } from './e2e-support/create-app';
import { sessionCookieFor } from './e2e-support/http';
import {
  bootPublicRecordingApp,
  createPublicRecordingHelpers,
  JPEG,
  MISSING_TOKEN,
  NOT_FOUND_BODY,
} from './e2e-support/public-recordings-fixtures';
import { STARTS_AT } from './e2e-support/lessons-fixtures';

const SHARE_KEYS = ['className', 'hasPoster', 'startsAt', 'title', 'topic'];
const TOPIC = 'Тема дня';

describe('Запись занятия по ссылке без входа (e2e, ADR-0204)', () => {
  let testApp: TestApp;
  const h = createPublicRecordingHelpers(() => testApp);
  const {
    server,
    uploadReady,
    staffRequest,
    publicGet,
    publicViews,
    state,
    sharedRecording,
    notFoundBody,
  } = h;
  const lessons = h.lessons;

  beforeAll(async () => {
    testApp = await bootPublicRecordingApp();
  }, 60_000);

  afterAll(async () => {
    await testApp.close();
  });

  afterEach(h.clearLessons);

  it('без сессии: все значения верны, ключи точные, с сессией тот же ответ', async () => {
    const teacher = await sessionCookieFor(testApp.app, ['teacher']);
    const admin = await sessionCookieFor(testApp.app, ['admin']);
    const { link, videoId } = await sharedRecording(teacher);
    expect(link.token).toMatch(PUBLIC_RECORDING_TOKEN_PATTERN);

    const res = await publicGet(link.token);

    expect(res.status).toBe(200);
    expect(Object.keys(res.body as object).sort()).toEqual(SHARE_KEYS);
    expect(res.body).toEqual({
      title: 'Запись',
      className: 'Тайцзицюань',
      topic: TOPIC,
      startsAt: '2026-09-03T16:00:00.000Z',
      hasPoster: true,
    } satisfies PublicRecordingDto);
    for (const cookie of [teacher, admin]) {
      const withSession = await publicGet(link.token).set('Cookie', cookie);
      expect(withSession.body).toEqual(res.body);
    }
    const text = res.text.toLowerCase();
    for (const forbidden of ['zoom', '"key"', 'videoid', videoId, 'sharetoken']) {
      expect(text).not.toContain(forbidden.toLowerCase());
    }
  });

  it('/video — 302 на подписанную ссылку с no-store; ?download=1 — с attachment', async () => {
    const teacher = await sessionCookieFor(testApp.app, ['teacher']);
    const { link } = await sharedRecording(teacher);

    const view = await publicGet(link.token, '/video');
    expect(view.status).toBe(302);
    expect(view.headers['cache-control']).toBe('no-store');
    expect(view.headers.location).toContain('fake-r2.example');
    expect(view.headers.location).not.toContain('attachment');

    const download = await publicGet(link.token, '/video?download=1');
    expect(download.status).toBe(302);
    expect(download.headers.location).toContain('attachment');
  });

  it('/video/poster — jpeg; у видео без кадра — 404 с общим текстом кадра', async () => {
    const teacher = await sessionCookieFor(testApp.app, ['teacher']);
    const { link } = await sharedRecording(teacher);
    const poster = await publicGet(link.token, '/video/poster');
    expect(poster.status).toBe(200);
    expect(poster.headers['content-type']).toContain('image/jpeg');
    expect(poster.headers['cache-control']).toBe('private, max-age=86400');
    expect(Buffer.from(poster.body as Buffer).equals(JPEG)).toBe(true);

    const bare = await sharedRecording(teacher, false);
    expect((await publicGet(bare.link.token)).body).toMatchObject({ hasPoster: false });
    const none = await publicGet(bare.link.token, '/video/poster');
    expect(none.status).toBe(404);
    expect((none.body as { message: string }).message).toBe(
      VIDEO_POSTER_NOT_FOUND_MESSAGE,
    );
  });

  it('счётчик — отдельное действие: /video его не трогает, POST views считает', async () => {
    const teacher = await sessionCookieFor(testApp.app, ['teacher']);
    const { link, videoId } = await sharedRecording(teacher);
    expect(link.views).toBe(0);

    await publicGet(link.token, '/video');
    expect((await state(teacher, videoId)).views).toBe(0);

    expect((await publicViews(link.token)).status).toBe(204);
    expect((await publicViews(link.token)).status).toBe(204);
    // Read-after-write: то, что насчитали зрители, видит штат.
    expect(await state(teacher, videoId)).toEqual({ token: link.token, views: 2 });
  });

  it('POST views без x-requested-with — 403, как любой мутирующий запрос', async () => {
    const teacher = await sessionCookieFor(testApp.app, ['teacher']);
    const { link, videoId } = await sharedRecording(teacher);
    const res = await request(server()).post(
      `/api/public/recordings/${link.token}/views`,
    );
    expect(res.status).toBe(403);
    expect((await state(teacher, videoId)).views).toBe(0);
  });

  it('все отказы — 404 с одним и тем же телом', async () => {
    const teacher = await sessionCookieFor(testApp.app, ['teacher']);
    const { link, videoId } = await sharedRecording(teacher);
    const loose = await uploadReady(teacher);
    const looseLesson = await lessons.lessonModel().create({
      classId: (await lessons.classModel().findOne())?._id,
      startsAt: new Date(STARTS_AT),
      durationMin: 60,
      recordings: [{ title: 'x', videoId: loose }],
    });
    const looseLink = (
      await staffRequest(teacher, 'post', loose, { lessonId: looseLesson._id.toString() })
    ).body as LessonVideoShareLinkDto;
    // Видео сняли с занятия: ссылка мертва, хотя видео цело.
    await lessons
      .lessonModel()
      .updateMany({ 'recordings.videoId': loose }, { $set: { recordings: [] } });
    await staffRequest(teacher, 'delete', videoId);

    const refusals = [
      await publicGet(MISSING_TOKEN),
      await publicGet('мусор'),
      await publicGet(MISSING_TOKEN, '/video'),
      await publicGet(MISSING_TOKEN, '/video/poster'),
      await publicViews(MISSING_TOKEN),
      await publicGet(link.token), // закрытая ссылка
      await publicGet(link.token, '/video'),
      await publicGet(link.token, '/video/poster'),
      await publicViews(link.token),
      await publicGet(looseLink.token), // видео отвязано от занятия
    ];
    for (const res of refusals) expect(notFoundBody(res)).toEqual(NOT_FOUND_BODY);
  });
});
