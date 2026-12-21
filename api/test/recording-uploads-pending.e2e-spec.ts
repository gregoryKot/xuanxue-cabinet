// e2e незаконченных загрузок записи (ADR-0209): список своих, отмена, страховочная
// привязка. Владелец загрузки — тот, кто её начал: чужую не видно и не отменить (404,
// SECURITY §3). R2 — фейки (recording-uploads-fixtures.ts).
import { DateTime } from 'luxon';
import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import type { LessonDto, PendingRecordingUploadDto } from '@xuanxue/shared';
import { LessonRecord } from '../src/lessons/lesson.schema';
import { LessonVideoRecord } from '../src/lesson-videos/lesson-video.schema';
import { RecordingBindSweepService } from '../src/lessons/recording-bind-sweep.service';
import { partBuffer, SMALL_SIZE } from './e2e-support/answer-video-fixtures';
import { sessionCookieFor } from './e2e-support/http';
import { useRecordingUploadsApp } from './e2e-support/recording-uploads-fixtures';

const UNKNOWN_ID = '507f1f77bcf86cd799439011';
const PENDING_KEYS = [
  'id',
  'lessonId',
  'sizeBytes',
  'partCount',
  'partBytes',
  'receivedParts',
  'createdAt',
  'updatedAt',
];

describe('Незаконченные загрузки записи (e2e, ADR-0209)', () => {
  const {
    app,
    parts,
    createPastLesson,
    completeFor,
    listFor,
    cancelFor,
    uploadedFor,
    getLesson,
  } = useRecordingUploadsApp();

  const videoModel = () =>
    app().get<Model<LessonVideoRecord>>(getModelToken(LessonVideoRecord.name));

  afterEach(async () => {
    await videoModel().deleteMany({});
  });

  describe('GET /recording-uploads', () => {
    it('без входа — 401, ученик — 403', async () => {
      const student = await sessionCookieFor(app(), []);

      expect((await listFor(undefined)).status).toBe(401);
      expect((await listFor(student)).status).toBe(403);
    });

    it('своя незаконченная загрузка: точный набор полей, без имени файла и ключей', async () => {
      const teacher = await sessionCookieFor(app(), ['teacher']);
      const lessonId = await createPastLesson(teacher);
      const videoId = await uploadedFor(teacher, lessonId, { title: 'Разбор' });

      const res = await listFor(teacher);

      expect(res.status).toBe(200);
      const [item] = res.body as PendingRecordingUploadDto[];
      expect(Object.keys(item ?? {}).sort()).toEqual([...PENDING_KEYS, 'title'].sort());
      expect(item).toMatchObject({
        id: videoId,
        lessonId,
        title: 'Разбор',
        sizeBytes: SMALL_SIZE,
        receivedParts: [1],
      });
      for (const hidden of ['key', 'uploadId', 'fingerprint', 'createdBy', 'url']) {
        expect(JSON.stringify(res.body)).not.toContain(`"${hidden}"`);
      }
    });

    it('чужие загрузки не видно, у каждого свой список', async () => {
      const alice = await sessionCookieFor(app(), ['teacher']);
      const bob = await sessionCookieFor(app(), ['teacher']);
      const lessonId = await createPastLesson(alice);
      const aliceUpload = await uploadedFor(alice, lessonId);
      await uploadedFor(bob, lessonId, { fingerprint: 'fp-bob' });

      const aliceList = (await listFor(alice)).body as PendingRecordingUploadDto[];
      const bobList = (await listFor(bob)).body as PendingRecordingUploadDto[];

      expect(aliceList.map((item) => item.id)).toEqual([aliceUpload]);
      expect(bobList).toHaveLength(1);
      expect(bobList[0]?.id).not.toBe(aliceUpload);
    });

    it('готовая запись и загрузка старого пути (без занятия) в списке не появляются', async () => {
      const teacher = await sessionCookieFor(app(), ['teacher']);
      const lessonId = await createPastLesson(teacher);
      const done = await uploadedFor(teacher, lessonId);
      await completeFor(teacher, done);
      const legacy = await parts.start(teacher, SMALL_SIZE, 'fp-legacy');
      expect(legacy.status).toBe(201);

      const res = await listFor(teacher);

      expect(res.body).toEqual([]);
    });

    it('фильтр по занятию, лимит по умолчанию и максимум, кривые параметры — 400', async () => {
      const teacher = await sessionCookieFor(app(), ['teacher']);
      const first = await createPastLesson(teacher);
      const second = await createPastLesson(teacher);
      await uploadedFor(teacher, first, { fingerprint: 'fp-a' });
      await uploadedFor(teacher, second, { fingerprint: 'fp-b' });

      const byLesson = (await listFor(teacher, `?lessonId=${first}`))
        .body as PendingRecordingUploadDto[];
      const limited = (await listFor(teacher, '?limit=1')).body as unknown[];

      expect(byLesson.map((item) => item.lessonId)).toEqual([first]);
      expect(limited).toHaveLength(1);
      expect((await listFor(teacher, '?limit=201')).status).toBe(400);
      expect((await listFor(teacher, '?limit=0')).status).toBe(400);
      expect((await listFor(teacher, '?lessonId=не-id')).status).toBe(400);
    });
  });

  describe('DELETE /recording-uploads/:videoId', () => {
    it('без входа — 401, ученик — 403', async () => {
      const student = await sessionCookieFor(app(), []);

      expect((await cancelFor(undefined, UNKNOWN_ID)).status).toBe(401);
      expect((await cancelFor(student, UNKNOWN_ID)).status).toBe(403);
    });

    it('отмена своей: 204, загрузка исчезает из списка, объект уходит в журнал сирот', async () => {
      const teacher = await sessionCookieFor(app(), ['teacher']);
      const lessonId = await createPastLesson(teacher);
      const videoId = await uploadedFor(teacher, lessonId);

      const res = await cancelFor(teacher, videoId);

      expect(res.status).toBe(204);
      expect((await listFor(teacher)).body).toEqual([]);
      await expect(videoModel().countDocuments({})).resolves.toBe(0);
      expect(
        (await parts.putPart(teacher, videoId, 1, partBuffer(SMALL_SIZE, true))).status,
      ).toBe(404);
    });

    it('повтор: загрузки уже нет — 404 (как у несуществующей), ничего не ломается', async () => {
      const teacher = await sessionCookieFor(app(), ['teacher']);
      const videoId = await uploadedFor(teacher, await createPastLesson(teacher));
      await cancelFor(teacher, videoId);

      const again = await cancelFor(teacher, videoId);

      expect(again.status).toBe(404);
    });

    it('чужую загрузку отменить нельзя: 404, у владельца она на месте', async () => {
      const alice = await sessionCookieFor(app(), ['teacher']);
      const bob = await sessionCookieFor(app(), ['admin']);
      const videoId = await uploadedFor(alice, await createPastLesson(alice));

      const res = await cancelFor(bob, videoId);

      expect(res.status).toBe(404);
      expect(((await listFor(alice)).body as unknown[]).length).toBe(1);
    });

    it('готовую запись так не удалить: 404, запись в занятии на месте', async () => {
      const teacher = await sessionCookieFor(app(), ['teacher']);
      const lessonId = await createPastLesson(teacher);
      const videoId = await uploadedFor(teacher, lessonId);
      await completeFor(teacher, videoId);

      const res = await cancelFor(teacher, videoId);

      expect(res.status).toBe(404);
      expect((await getLesson(teacher, lessonId)).recordings).toHaveLength(1);
    });

    it('несуществующий и кривой id — 404', async () => {
      const teacher = await sessionCookieFor(app(), ['teacher']);

      expect((await cancelFor(teacher, UNKNOWN_ID)).status).toBe(404);
      expect((await cancelFor(teacher, 'не-id')).status).toBe(404);
    });
  });

  describe('страховочная привязка', () => {
    const later = () => DateTime.utc().plus({ hours: 1 });

    /** Файл собран и готов, а `complete` до привязки не дошёл: готовое видео без записи. */
    async function readyWithoutRecording(
      cookie: string,
      lessonId: string,
    ): Promise<string> {
      const videoId = await uploadedFor(cookie, lessonId, { title: 'Файлом' });
      await completeFor(cookie, videoId);
      await app()
        .get<Model<LessonRecord>>(getModelToken(LessonRecord.name))
        .updateOne({ 'recordings.videoId': videoId }, { $set: { recordings: [] } });
      return videoId;
    }

    it('готовое видео, не вставшее в занятие, привязывается тиком — запись одна', async () => {
      const teacher = await sessionCookieFor(app(), ['teacher']);
      const lessonId = await createPastLesson(teacher);
      const videoId = await readyWithoutRecording(teacher, lessonId);
      const sweep = app().get(RecordingBindSweepService);

      await expect(sweep.bindReady(later())).resolves.toEqual({ bound: 1, detached: 0 });
      await sweep.bindReady(later());

      const { recordings } = await getLesson(teacher, lessonId);
      expect(recordings).toEqual([expect.objectContaining({ title: 'Файлом', videoId })]);
    });

    it('гонка complete и тика: в занятии ровно одна запись', async () => {
      const teacher = await sessionCookieFor(app(), ['teacher']);
      const lessonId = await createPastLesson(teacher);
      const videoId = await readyWithoutRecording(teacher, lessonId);
      const sweep = app().get(RecordingBindSweepService);

      const [complete] = await Promise.all([
        completeFor(teacher, videoId),
        sweep.bindReady(later()),
      ]);

      expect([200, 201]).toContain(complete.status);
      const lesson: LessonDto = await getLesson(teacher, lessonId);
      expect(lesson.recordings.filter((r) => r.videoId === videoId)).toHaveLength(1);
    });
  });
});
