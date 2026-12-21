// Общие шаги e2e записи по ссылке без входа (ADR-0204): запуск приложения с фейковым R2,
// запросы штата и зрителя, занятие с записью и открытой ссылкой. Вынесены, чтобы два
// спека уместились в потолок файл-храповика (CLAUDE.md «Храповики»).
import request from 'supertest';
import type {
  LessonDto,
  LessonVideoShareLinkDto,
  LessonVideoShareStateDto,
} from '@xuanxue/shared';
import { PUBLIC_RECORDING_NOT_FOUND_MESSAGE } from '@xuanxue/shared';
import { FileStoreService } from '../../src/storage/file-store.service';
import { MultipartStoreService } from '../../src/storage/multipart-store.service';
import { createTestApp, type TestApp } from './create-app';
import { createExamVideoPartsHelpers } from './exam-video-parts-fixtures';
import { FakeFileStore } from './fake-file-store';
import { FakeMultipartStore } from './fake-multipart-store';
import { withCsrf } from './http';
import { createLessonVideoFlow } from './lesson-videos-fixtures';
import { createLessonTestHelpers, STARTS_AT } from './lessons-fixtures';

export const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1]);
export const MISSING_TOKEN = 'A'.repeat(32);
export const NOT_FOUND_BODY = {
  statusCode: 404,
  code: 'not_found',
  message: PUBLIC_RECORDING_NOT_FOUND_MESSAGE,
};
const TOPIC = 'Тема дня';

export function bootPublicRecordingApp(): Promise<TestApp> {
  return createTestApp((builder) => {
    builder.overrideProvider(FileStoreService).useValue(new FakeFileStore());
    builder.overrideProvider(MultipartStoreService).useValue(new FakeMultipartStore());
  });
}

export function createPublicRecordingHelpers(getApp: () => TestApp) {
  const lessons = createLessonTestHelpers(getApp);
  const parts = createExamVideoPartsHelpers(getApp, '/api/lesson-videos');
  const { uploadReady, addRecording } = createLessonVideoFlow(lessons, parts);
  const server = parts.server;

  function staffRequest(
    cookie: string | undefined,
    method: 'get' | 'post' | 'delete',
    id: string,
    body?: Record<string, unknown>,
  ): request.Test {
    const path = `/api/lesson-videos/${id}/share-link`;
    const req =
      method === 'get'
        ? request(server()).get(path)
        : withCsrf(request(server())[method](path));
    const authed = cookie ? req.set('Cookie', cookie) : req;
    return body ? authed.send(body) : authed;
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
    const opened = await staffRequest(teacher, 'post', videoId, { lessonId });
    expect(opened.status).toBe(200);
    return { lessonId, videoId, link: opened.body as LessonVideoShareLinkDto };
  }

  /** Тело отказа целиком, без requestId (он у каждого ответа свой). */
  function notFoundBody(res: request.Response): Record<string, unknown> {
    expect(res.status).toBe(404);
    const { requestId: _requestId, ...rest } = res.body as Record<string, unknown>;
    return rest;
  }

  async function clearLessons(): Promise<void> {
    await lessons.lessonModel().deleteMany({});
    await lessons.classModel().deleteMany({});
    await lessons.broadcastModel().deleteMany({});
  }

  return {
    lessons,
    parts,
    server,
    uploadReady,
    addRecording,
    staffRequest,
    publicGet,
    publicViews,
    state,
    createLesson,
    sharedRecording,
    notFoundBody,
    clearLessons,
  };
}
