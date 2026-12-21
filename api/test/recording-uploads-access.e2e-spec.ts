// e2e прав и проверок загрузки записи, привязанной к занятию (ADR-0207). Данные школы
// (ADR-0010): права по роли, а завершает загрузку только тот, кто её начал; чужая и
// несуществующая отвечают одинаково — 404 (SECURITY §3). Путь целиком — в
// recording-uploads.e2e-spec.ts.
import type { ApiErrorBody, VideoUploadDto } from '@xuanxue/shared';
import {
  FILE_STORAGE_OFF_MESSAGE,
  LESSON_VIDEO_LIMITS,
  LESSON_VIDEO_NOT_FOUND_MESSAGE,
} from '@xuanxue/shared';
import request from 'supertest';
import { partBuffer, SMALL_SIZE } from './e2e-support/answer-video-fixtures';
import { sessionCookieFor } from './e2e-support/http';
import { useRecordingUploadsApp } from './e2e-support/recording-uploads-fixtures';

const UNKNOWN_ID = '507f1f77bcf86cd799439011';

describe('Права и проверки загрузки записи занятия (e2e, ADR-0207)', () => {
  const {
    app,
    fileStore,
    parts,
    createPastLesson,
    startFor,
    completeFor,
    uploadedFor,
    getLesson,
  } = useRecordingUploadsApp();

  describe('проверки старта', () => {
    it('занятия нет — 404; не id — 400', async () => {
      const teacher = await sessionCookieFor(app(), ['teacher']);
      const base = { sizeBytes: SMALL_SIZE, fingerprint: 'fp-1' };

      const missing = await startFor(teacher, { ...base, lessonId: UNKNOWN_ID });
      const broken = await startFor(teacher, { ...base, lessonId: 'не-id' });

      expect(missing.status).toBe(404);
      expect(broken.status).toBe(400);
    });

    it('ссылка не https и слишком длинное название — 400 на старте, до загрузки файла', async () => {
      const teacher = await sessionCookieFor(app(), ['teacher']);
      const lessonId = await createPastLesson(teacher);
      const base = { lessonId, sizeBytes: SMALL_SIZE, fingerprint: 'fp-1' };

      const http = await startFor(teacher, { ...base, url: 'http://a.example/r' });
      const longTitle = await startFor(teacher, { ...base, title: 'я'.repeat(121) });

      expect([http.status, longTitle.status]).toEqual([400, 400]);
    });

    it('потолок 2000 МБ как у прежней загрузки: ровно он принимается, на байт больше — 400', async () => {
      const teacher = await sessionCookieFor(app(), ['teacher']);
      const lessonId = await createPastLesson(teacher);
      const base = { lessonId, fingerprint: 'fp-big' };

      const atLimit = await startFor(teacher, {
        ...base,
        sizeBytes: LESSON_VIDEO_LIMITS.maxBytes,
      });
      const over = await startFor(teacher, {
        ...base,
        sizeBytes: LESSON_VIDEO_LIMITS.maxBytes + 1,
      });

      expect(atLimit.status).toBe(201);
      expect(over.status).toBe(400);
    });

    it('R2 не подключён — 503 с советом', async () => {
      const teacher = await sessionCookieFor(app(), ['teacher']);
      const lessonId = await createPastLesson(teacher);
      fileStore.enabled = false;

      const res = await startFor(teacher, {
        lessonId,
        sizeBytes: SMALL_SIZE,
        fingerprint: 'fp-1',
      });

      expect(res.status).toBe(503);
      expect((res.body as ApiErrorBody).message).toBe(FILE_STORAGE_OFF_MESSAGE);
    });
  });

  describe('роли и владение (SECURITY §3)', () => {
    it('без сессии — 401, ученик без ролей — 403', async () => {
      const student = await sessionCookieFor(app(), []);
      const body = { lessonId: UNKNOWN_ID, sizeBytes: SMALL_SIZE, fingerprint: 'fp-1' };

      const statuses = await Promise.all([
        startFor(undefined, body),
        completeFor(undefined, UNKNOWN_ID),
        startFor(student, body),
        completeFor(student, UNKNOWN_ID),
      ]);

      expect(statuses.map((res) => res.status)).toEqual([401, 401, 403, 403]);
    });

    it('старт без заголовка x-requested-with — 403 (CSRF, SECURITY §2)', async () => {
      const teacher = await sessionCookieFor(app(), ['teacher']);
      const lessonId = await createPastLesson(teacher);

      const res = await request(parts.server())
        .post('/api/recording-uploads')
        .set('Cookie', teacher)
        .send({ lessonId, sizeBytes: SMALL_SIZE, fingerprint: 'fp-1' });

      expect(res.status).toBe(403);
    });

    it('чужую загрузку завершить нельзя, запись в занятие не встаёт; чужой и неизвестный id — один 404', async () => {
      const owner = await sessionCookieFor(app(), ['teacher']);
      const stranger = await sessionCookieFor(app(), ['teacher']);
      const lessonId = await createPastLesson(owner);
      const videoId = await uploadedFor(owner, lessonId);

      const foreign = await completeFor(stranger, videoId);
      const unknown = await completeFor(stranger, UNKNOWN_ID);

      expect(foreign.status).toBe(404);
      expect(unknown.status).toBe(404);
      expect((foreign.body as ApiErrorBody).message).toBe(LESSON_VIDEO_NOT_FOUND_MESSAGE);
      expect(foreign.body).toMatchObject({
        message: (unknown.body as ApiErrorBody).message,
      });
      expect((await getLesson(owner, lessonId)).recordings).toEqual([]);
    });

    it('загрузка прежнего пути (без занятия) через новый complete — 404', async () => {
      const teacher = await sessionCookieFor(app(), ['teacher']);
      const started = await parts.start(teacher, SMALL_SIZE);
      const { id } = started.body as VideoUploadDto;
      await parts.putPart(teacher, id, 1, partBuffer(SMALL_SIZE, true));

      const res = await completeFor(teacher, id);

      expect(res.status).toBe(404);
    });
  });
});
