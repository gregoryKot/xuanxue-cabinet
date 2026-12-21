// e2e записи занятия по ссылке без входа (ADR-0204): штат открывает и закрывает ссылку,
// человек без сессии смотрит по токену. Настоящий AppModule на MongoMemoryServer; R2 —
// FakeFileStore. Любой отказ — один и тот же 404 с одним телом (SECURITY §3).
import request from 'supertest';
import type {
  LessonDto,
  LessonVideoShareLinkDto,
  LessonVideoShareStateDto,
  PublicRecordingDto,
} from '@xuanxue/shared';
import {
  LESSON_VIDEO_NOT_ATTACHED_MESSAGE,
  PUBLIC_RECORDING_NOT_FOUND_MESSAGE,
  PUBLIC_RECORDING_TOKEN_PATTERN,
  VIDEO_POSTER_NOT_FOUND_MESSAGE,
} from '@xuanxue/shared';
import { FileStoreService } from '../src/storage/file-store.service';
import { MultipartStoreService } from '../src/storage/multipart-store.service';
import { createTestApp, type TestApp } from './e2e-support/create-app';
import { createExamVideoPartsHelpers } from './e2e-support/exam-video-parts-fixtures';
import { FakeFileStore } from './e2e-support/fake-file-store';
import { FakeMultipartStore } from './e2e-support/fake-multipart-store';
import { sessionCookieFor, withCsrf } from './e2e-support/http';
import { createLessonVideoFlow } from './e2e-support/lesson-videos-fixtures';
import { createLessonTestHelpers, STARTS_AT } from './e2e-support/lessons-fixtures';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1]);
const SHARE_KEYS = ['className', 'hasPoster', 'startsAt', 'title', 'topic'];
const TOPIC = 'Тема дня';
const MISSING_TOKEN = 'A'.repeat(32);

describe('Запись занятия по ссылке без входа (e2e, ADR-0204)', () => {
  let testApp: TestApp;
  const lessons = createLessonTestHelpers(() => testApp);
  const parts = createExamVideoPartsHelpers(() => testApp, '/api/lesson-videos');
  const { uploadReady, addRecording } = createLessonVideoFlow(lessons, parts);
  const server = parts.server;

  beforeAll(async () => {
    testApp = await createTestApp((builder) => {
      builder.overrideProvider(FileStoreService).useValue(new FakeFileStore());
      builder.overrideProvider(MultipartStoreService).useValue(new FakeMultipartStore());
    });
  }, 60_000);

  afterAll(async () => {
    await testApp.close();
  });

  afterEach(async () => {
    await lessons.lessonModel().deleteMany({});
    await lessons.classModel().deleteMany({});
    await lessons.broadcastModel().deleteMany({});
  });

  function staffRequest(
    cookie: string | undefined,
    method: 'get' | 'post' | 'delete',
    id: string,
  ): request.Test {
    const path = `/api/lesson-videos/${id}/share-link`;
    const req =
      method === 'get'
        ? request(server()).get(path)
        : withCsrf(request(server())[method](path));
    return cookie ? req.set('Cookie', cookie) : req;
  }

  function publicGet(token: string, suffix = ''): request.Test {
    return request(server()).get(`/api/public/recordings/${token}${suffix}`);
  }

  function publicViews(token: string): request.Test {
    return withCsrf(request(server()).post(`/api/public/recordings/${token}/views`));
  }

  async function state(cookie: string, id: string): Promise<LessonVideoShareStateDto> {
    return (await staffRequest(cookie, 'get', id)).body as LessonVideoShareStateDto;
  }

  /** Занятие с темой в прошлом: у класса своё название, чтобы ошибка соединения была видна. */
  async function createLesson(teacher: string): Promise<{ lessonId: string }> {
    await lessons.classModel().create({ title: 'Чужой класс', format: 'online' });
    const classId = await lessons.createClass();
    const created = await lessons.postLesson(teacher, {
      classId,
      startsAt: STARTS_AT,
      topic: TOPIC,
    });
    return { lessonId: (created.body as LessonDto).id };
  }

  /** Видео (с кадром или без), привязанное к занятию, и открытая ссылка. */
  async function sharedRecording(teacher: string, withPoster = true) {
    const { lessonId } = await createLesson(teacher);
    const videoId = await uploadReady(teacher, withPoster ? JPEG : undefined);
    const added = await addRecording(teacher, lessonId, { title: 'Запись', videoId });
    expect(added.status).toBe(201);
    const opened = await staffRequest(teacher, 'post', videoId);
    expect(opened.status).toBe(200);
    return { lessonId, videoId, link: opened.body as LessonVideoShareLinkDto };
  }

  /** Тело отказа целиком, без requestId (он у каждого ответа свой). */
  function notFoundBody(res: request.Response): Record<string, unknown> {
    expect(res.status).toBe(404);
    const { requestId: _requestId, ...rest } = res.body as Record<string, unknown>;
    return rest;
  }

  const NOT_FOUND_BODY = {
    statusCode: 404,
    code: 'not_found',
    message: PUBLIC_RECORDING_NOT_FOUND_MESSAGE,
  };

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
    await lessons.lessonModel().create({
      classId: (await lessons.classModel().findOne())?._id,
      startsAt: new Date(STARTS_AT),
      durationMin: 60,
      recordings: [{ title: 'x', videoId: loose }],
    });
    const looseLink = (await staffRequest(teacher, 'post', loose))
      .body as LessonVideoShareLinkDto;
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

  it('после DELETE + POST токен другой, старый мёртв навсегда', async () => {
    const teacher = await sessionCookieFor(testApp.app, ['teacher']);
    const { link, videoId } = await sharedRecording(teacher);
    expect((await staffRequest(teacher, 'delete', videoId)).status).toBe(204);
    expect(await state(teacher, videoId)).toEqual({ token: null, views: 0 });

    const next = (await staffRequest(teacher, 'post', videoId))
      .body as LessonVideoShareLinkDto;

    expect(next.token).not.toBe(link.token);
    expect((await publicGet(next.token)).status).toBe(200);
    expect(notFoundBody(await publicGet(link.token))).toEqual(NOT_FOUND_BODY);
  });

  it('видео не в записи занятия — открыть ссылку нельзя (409); недогруженному — 404', async () => {
    const teacher = await sessionCookieFor(testApp.app, ['teacher']);
    const loose = await uploadReady(teacher);
    const res = await staffRequest(teacher, 'post', loose);
    expect(res.status).toBe(409);
    expect((res.body as { message: string }).message).toBe(
      LESSON_VIDEO_NOT_ATTACHED_MESSAGE,
    );

    const upload = await parts.start(teacher, 10);
    const uploadingId = (upload.body as { id: string }).id;
    expect((await staffRequest(teacher, 'post', uploadingId)).status).toBe(404);
  });

  it('ученик и гость не читают, не открывают и не закрывают ссылку', async () => {
    const teacher = await sessionCookieFor(testApp.app, ['teacher']);
    const student = await sessionCookieFor(testApp.app, []);
    const { link, videoId } = await sharedRecording(teacher);

    for (const method of ['get', 'post', 'delete'] as const) {
      expect((await staffRequest(student, method, videoId)).status).toBe(403);
      expect((await staffRequest(undefined, method, videoId)).status).toBe(401);
    }
    expect((await publicGet(link.token)).status).toBe(200);
  });

  it('помощник учителя открывает ссылку, повтор отдаёт тот же токен', async () => {
    const assistant = await sessionCookieFor(testApp.app, ['assistant']);
    const teacher = await sessionCookieFor(testApp.app, ['teacher']);
    const { link, videoId } = await sharedRecording(teacher);

    const again = await staffRequest(assistant, 'post', videoId);

    expect(again.status).toBe(200);
    expect((again.body as LessonVideoShareLinkDto).token).toBe(link.token);
  });
});
