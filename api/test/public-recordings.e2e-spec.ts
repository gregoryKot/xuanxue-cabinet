// e2e записи занятия по ссылке без входа (ADR-0204): штат открывает и закрывает
// ссылку, человек без сессии смотрит по токену. Настоящий AppModule на
// MongoMemoryServer; R2 — FakeFileStore. Любой отказ — один и тот же 404 с одним
// текстом, причину не называем (SECURITY §3).
import request from 'supertest';
import type {
  ApiErrorBody,
  LessonVideoShareLinkDto,
  PublicRecordingDto,
} from '@xuanxue/shared';
import {
  PUBLIC_RECORDING_NOT_FOUND_MESSAGE,
  PUBLIC_RECORDING_TOKEN_PATTERN,
} from '@xuanxue/shared';
import { FileStoreService } from '../src/storage/file-store.service';
import { MultipartStoreService } from '../src/storage/multipart-store.service';
import { createTestApp, type TestApp } from './e2e-support/create-app';
import { createExamVideoPartsHelpers } from './e2e-support/exam-video-parts-fixtures';
import { FakeFileStore } from './e2e-support/fake-file-store';
import { FakeMultipartStore } from './e2e-support/fake-multipart-store';
import { sessionCookieFor, withCsrf } from './e2e-support/http';
import { createLessonVideoFlow } from './e2e-support/lesson-videos-fixtures';
import { createLessonTestHelpers } from './e2e-support/lessons-fixtures';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1]);
const SHARE_KEYS = ['className', 'hasPoster', 'startsAt', 'title', 'topic'];

describe('Запись занятия по ссылке без входа (e2e, ADR-0204)', () => {
  let testApp: TestApp;
  let fileStore: FakeFileStore;
  const lessons = createLessonTestHelpers(() => testApp);
  const parts = createExamVideoPartsHelpers(() => testApp, '/api/lesson-videos');
  const { uploadReady, createPastLesson, addRecording } = createLessonVideoFlow(
    lessons,
    parts,
  );
  const server = parts.server;

  beforeAll(async () => {
    fileStore = new FakeFileStore();
    testApp = await createTestApp((builder) => {
      builder.overrideProvider(FileStoreService).useValue(fileStore);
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

  function shareLink(cookie: string | undefined, id: string, method: 'post' | 'delete') {
    const req = withCsrf(
      request(server())[method](`/api/lesson-videos/${id}/share-link`),
    );
    return cookie ? req.set('Cookie', cookie) : req;
  }

  function publicGet(token: string, suffix = ''): request.Test {
    return request(server()).get(`/api/public/recordings/${token}${suffix}`);
  }

  /** Готовое видео с кадром, привязанное к занятию, и открытая ссылка. */
  async function sharedRecording(teacher: string) {
    const lessonId = await createPastLesson(teacher);
    const videoId = await uploadReady(teacher, JPEG);
    const added = await addRecording(teacher, lessonId, { title: 'Запись', videoId });
    expect(added.status).toBe(201);
    const opened = await shareLink(teacher, videoId, 'post');
    expect(opened.status).toBe(200);
    return { lessonId, videoId, link: opened.body as LessonVideoShareLinkDto };
  }

  function expectUniformNotFound(res: request.Response): void {
    expect(res.status).toBe(404);
    expect((res.body as ApiErrorBody).message).toBe(PUBLIC_RECORDING_NOT_FOUND_MESSAGE);
  }

  it('без сессии: JSON с точным набором ключей, без Zoom, ключа и id видео', async () => {
    const teacher = await sessionCookieFor(testApp.app, ['teacher']);
    const { link, videoId } = await sharedRecording(teacher);
    expect(link.token).toMatch(PUBLIC_RECORDING_TOKEN_PATTERN);

    const res = await publicGet(link.token);

    expect(res.status).toBe(200);
    const body = res.body as PublicRecordingDto;
    expect(Object.keys(body).sort()).toEqual(SHARE_KEYS);
    expect(body).toMatchObject({ title: 'Запись', hasPoster: true });
    const text = res.text.toLowerCase();
    for (const forbidden of ['zoom', '"key"', 'videoid', videoId, 'sharetoken']) {
      expect(text).not.toContain(forbidden.toLowerCase());
    }
  });

  it('/video — 302 на подписанную ссылку с no-store, счётчик растёт', async () => {
    const teacher = await sessionCookieFor(testApp.app, ['teacher']);
    const { link, videoId } = await sharedRecording(teacher);
    expect(link.views).toBe(0);

    const res = await publicGet(link.token, '/video');
    expect(res.status).toBe(302);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers.location).toContain('fake-r2.example');
    await publicGet(link.token, '/video');

    // Read-after-write: то, что насчитала отдача, видит штат в ответе на запрос ссылки.
    const again = (await shareLink(teacher, videoId, 'post'))
      .body as LessonVideoShareLinkDto;
    expect(again).toEqual({ token: link.token, views: 2 });
  });

  it('/poster — jpeg; у видео без кадра — 404', async () => {
    const teacher = await sessionCookieFor(testApp.app, ['teacher']);
    const { link } = await sharedRecording(teacher);
    const poster = await publicGet(link.token, '/poster');
    expect(poster.status).toBe(200);
    expect(poster.headers['content-type']).toContain('image/jpeg');

    const lessonId = await createPastLesson(teacher);
    const videoId = await uploadReady(teacher);
    await addRecording(teacher, lessonId, { title: 'Без кадра', videoId });
    const noPoster = (await shareLink(teacher, videoId, 'post'))
      .body as LessonVideoShareLinkDto;
    expect((await publicGet(noPoster.token)).body).toMatchObject({ hasPoster: false });
    expect((await publicGet(noPoster.token, '/poster')).status).toBe(404);
  });

  it('все отказы — одинаковый 404: неверный токен, мусор, закрытая ссылка, отвязанное и недогруженное видео', async () => {
    const teacher = await sessionCookieFor(testApp.app, ['teacher']);
    const { link, videoId, lessonId } = await sharedRecording(teacher);

    expectUniformNotFound(await publicGet('A'.repeat(32)));
    expectUniformNotFound(await publicGet('мусор'));
    expectUniformNotFound(await publicGet('A'.repeat(32), '/video'));

    // Видео открыли ссылкой, но в записи занятия его нет.
    const loose = await uploadReady(teacher);
    const looseLink = (await shareLink(teacher, loose, 'post'))
      .body as LessonVideoShareLinkDto;
    expectUniformNotFound(await publicGet(looseLink.token));

    // Видео ещё грузится: ссылку на него штат не получит вовсе.
    const upload = await parts.start(teacher, 10);
    const uploadingId = (upload.body as { id: string }).id;
    expect((await shareLink(teacher, uploadingId, 'post')).status).toBe(404);

    // Закрытая ссылка.
    expect((await shareLink(teacher, videoId, 'delete')).status).toBe(204);
    expectUniformNotFound(await publicGet(link.token));
    expectUniformNotFound(await publicGet(link.token, '/video'));
    expectUniformNotFound(await publicGet(link.token, '/poster'));
    expect(lessonId).toBeTruthy();
  });

  it('после DELETE + POST токен другой, старый мёртв навсегда', async () => {
    const teacher = await sessionCookieFor(testApp.app, ['teacher']);
    const { link, videoId } = await sharedRecording(teacher);
    await shareLink(teacher, videoId, 'delete');

    const next = (await shareLink(teacher, videoId, 'post'))
      .body as LessonVideoShareLinkDto;

    expect(next.token).not.toBe(link.token);
    expect((await publicGet(next.token)).status).toBe(200);
    expectUniformNotFound(await publicGet(link.token));
  });

  it('ученик и гость не открывают и не закрывают ссылку', async () => {
    const teacher = await sessionCookieFor(testApp.app, ['teacher']);
    const student = await sessionCookieFor(testApp.app, []);
    const { link, videoId } = await sharedRecording(teacher);

    expect((await shareLink(student, videoId, 'post')).status).toBe(403);
    expect((await shareLink(student, videoId, 'delete')).status).toBe(403);
    expect((await shareLink(undefined, videoId, 'post')).status).toBe(401);
    expect((await shareLink(undefined, videoId, 'delete')).status).toBe(401);
    // Ссылка после этого жива.
    expect((await publicGet(link.token)).status).toBe(200);
  });

  it('помощник учителя открывает ссылку, повтор отдаёт тот же токен', async () => {
    const assistant = await sessionCookieFor(testApp.app, ['assistant']);
    const teacher = await sessionCookieFor(testApp.app, ['teacher']);
    const { link, videoId } = await sharedRecording(teacher);

    const again = await shareLink(assistant, videoId, 'post');

    expect(again.status).toBe(200);
    expect((again.body as LessonVideoShareLinkDto).token).toBe(link.token);
  });
});
