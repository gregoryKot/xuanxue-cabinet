// Общая обвязка e2e загрузки записи, привязанной к занятию (ADR-0207): приложение на
// фейковом R2 и шаги — старт с занятием, часть, complete, чтение занятия. Части идут
// прежним `/lesson-videos` (exam-video-parts-fixtures.ts). Вынесена, чтобы два спека
// (путь и доступ) уместились в потолок файл-храповика и не повторяли `beforeAll`.
import request from 'supertest';
import type {
  CompleteVideoUploadInput,
  LessonDto,
  VideoUploadDto,
} from '@xuanxue/shared';
import { FileStoreService } from '../../src/storage/file-store.service';
import { MultipartStoreService } from '../../src/storage/multipart-store.service';
import { partBuffer, SMALL_SIZE } from './answer-video-fixtures';
import { createTestApp, type TestApp } from './create-app';
import { createExamVideoPartsHelpers } from './exam-video-parts-fixtures';
import { FakeFileStore } from './fake-file-store';
import { FakeMultipartStore } from './fake-multipart-store';
import { withCsrf } from './http';
import { createLessonVideoFlow } from './lesson-videos-fixtures';
import { createLessonTestHelpers } from './lessons-fixtures';

export function useRecordingUploadsApp() {
  let testApp: TestApp;
  const fileStore = new FakeFileStore();
  const multipart = new FakeMultipartStore();
  const lessons = createLessonTestHelpers(() => testApp);
  const parts = createExamVideoPartsHelpers(() => testApp, '/api/lesson-videos');
  const { createPastLesson } = createLessonVideoFlow(lessons, parts);

  beforeAll(async () => {
    testApp = await createTestApp((builder) => {
      builder.overrideProvider(FileStoreService).useValue(fileStore);
      builder.overrideProvider(MultipartStoreService).useValue(multipart);
    });
  }, 60_000);

  afterAll(async () => {
    await testApp.close();
  });

  beforeEach(() => {
    fileStore.enabled = true;
    multipart.enabled = true;
  });

  afterEach(async () => {
    await lessons.lessonModel().deleteMany({});
    await lessons.classModel().deleteMany({});
    await lessons.broadcastModel().deleteMany({});
  });

  function startFor(
    cookie: string | undefined,
    body: Record<string, unknown>,
  ): request.Test {
    const req = withCsrf(request(parts.server()).post('/api/recording-uploads'));
    return (cookie ? req.set('Cookie', cookie) : req).send(body);
  }

  function completeFor(
    cookie: string | undefined,
    videoId: string,
    body?: CompleteVideoUploadInput,
  ): request.Test {
    const req = withCsrf(
      request(parts.server()).post(`/api/recording-uploads/${videoId}/complete`),
    );
    const withSession = cookie ? req.set('Cookie', cookie) : req;
    return body ? withSession.send(body) : withSession;
  }

  function listFor(cookie: string | undefined, query = ''): request.Test {
    const req = request(parts.server()).get(`/api/recording-uploads${query}`);
    return cookie ? req.set('Cookie', cookie) : req;
  }

  function cancelFor(cookie: string | undefined, videoId: string): request.Test {
    const req = withCsrf(
      request(parts.server()).delete(`/api/recording-uploads/${videoId}`),
    );
    return cookie ? req.set('Cookie', cookie) : req;
  }

  /** Старт для занятия и единственная часть: загрузка готова к `complete`. */
  async function uploadedFor(
    cookie: string,
    lessonId: string,
    extra: Record<string, unknown> = {},
  ): Promise<string> {
    const started = await startFor(cookie, {
      lessonId,
      sizeBytes: SMALL_SIZE,
      fingerprint: 'fp-1',
      ...extra,
    });
    if (started.status !== 201) {
      throw new Error(`uploadedFor: старт вернул ${started.status}: ${started.text}`);
    }
    const { id } = started.body as VideoUploadDto;
    await parts.putPart(cookie, id, 1, partBuffer(SMALL_SIZE, true));
    return id;
  }

  async function getLesson(cookie: string, lessonId: string): Promise<LessonDto> {
    const res = await request(parts.server())
      .get(`/api/lessons/${lessonId}`)
      .set('Cookie', cookie);
    return res.body as LessonDto;
  }

  return {
    app: () => testApp.app,
    fileStore,
    lessons,
    parts,
    createPastLesson,
    startFor,
    completeFor,
    listFor,
    cancelFor,
    uploadedFor,
    getLesson,
  };
}
