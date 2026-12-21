// e2e загрузки записи, привязанной к занятию (ADR-0207): старт называет занятие,
// `complete` сам ставит запись в него; повтор и гонка не плодят вторую запись,
// докачка ищет загрузку по человеку, файлу и занятию. Права и проверки старта — в
// recording-uploads-access.e2e-spec.ts. R2 не поднимаем: фейки (recording-uploads-fixtures.ts).
import type { LessonDto, VideoUploadDto } from '@xuanxue/shared';
import { partBuffer, SMALL_SIZE } from './e2e-support/answer-video-fixtures';
import { sessionCookieFor } from './e2e-support/http';
import { useRecordingUploadsApp } from './e2e-support/recording-uploads-fixtures';

const RECORDING_URL = 'https://cloud.example/rec-bound';
const UPLOAD_KEYS = ['id', 'partCount', 'partBytes', 'receivedParts'];

describe('Загрузка записи, привязанная к занятию (e2e, ADR-0207)', () => {
  const { app, parts, createPastLesson, startFor, completeFor, uploadedFor, getLesson } =
    useRecordingUploadsApp();

  it('весь путь: старт с занятием → часть → complete → запись уже в занятии', async () => {
    const teacher = await sessionCookieFor(app(), ['teacher']);
    const lessonId = await createPastLesson(teacher);

    const started = await startFor(teacher, {
      lessonId,
      sizeBytes: SMALL_SIZE,
      fingerprint: 'fp-1',
      title: 'Запись файлом',
      url: RECORDING_URL,
    });
    expect(started.status).toBe(201);
    expect(Object.keys(started.body as object).sort()).toEqual([...UPLOAD_KEYS].sort());
    const upload = started.body as VideoUploadDto;
    await parts.putPart(teacher, upload.id, 1, partBuffer(SMALL_SIZE, true));

    const done = await completeFor(teacher, upload.id);

    expect(done.status).toBe(201);
    const lesson = done.body as LessonDto;
    expect(lesson.id).toBe(lessonId);
    expect(lesson.recordings).toEqual([
      {
        id: expect.any(String) as string,
        title: 'Запись файлом',
        url: RECORDING_URL,
        videoId: upload.id,
      },
    ]);
    for (const hidden of ['key', 'uploadId', 'fingerprint', 'createdBy', 'lessonId']) {
      expect(JSON.stringify(done.body)).not.toContain(`"${hidden}"`);
    }
    // Read-after-write: то, что вернул complete, лежит в занятии.
    expect((await getLesson(teacher, lessonId)).recordings).toEqual(lesson.recordings);
  });

  it('название по умолчанию — название класса, ссылки нет: запись видна только в кабинете', async () => {
    const teacher = await sessionCookieFor(app(), ['assistant']);
    const lessonId = await createPastLesson(teacher);
    const videoId = await uploadedFor(teacher, lessonId);

    const done = await completeFor(teacher, videoId);

    const [recording] = (done.body as LessonDto).recordings;
    expect(recording).toEqual({
      id: expect.any(String) as string,
      title: expect.any(String) as string,
      videoId,
    });
    expect(recording?.title).not.toBe('');
  });

  it('повтор complete отдаёт то же занятие и не добавляет вторую запись', async () => {
    const teacher = await sessionCookieFor(app(), ['teacher']);
    const lessonId = await createPastLesson(teacher);
    const videoId = await uploadedFor(teacher, lessonId, { title: 'Запись' });

    const first = await completeFor(teacher, videoId);
    const again = await completeFor(teacher, videoId);

    expect(again.status).toBe(201);
    expect(again.body).toEqual(first.body);
    expect((await getLesson(teacher, lessonId)).recordings).toHaveLength(1);
  });

  // Сборка файла в R2 при гонке — дело ядра (video-upload-complete.ts, F47); фейковый
  // R2 второй сборки не переживает, поэтому файл готовим заранее: гоняются два шага
  // привязки, а их общий инвариант — одна запись на videoId ($nor в addRecording).
  it('два complete одновременно — одна запись в занятии', async () => {
    const teacher = await sessionCookieFor(app(), ['teacher']);
    const lessonId = await createPastLesson(teacher);
    const videoId = await uploadedFor(teacher, lessonId, { title: 'Запись' });
    expect((await parts.complete(teacher, videoId)).status).toBe(201);

    const [a, b] = await Promise.all([
      completeFor(teacher, videoId),
      completeFor(teacher, videoId),
    ]);

    expect([a.status, b.status]).toEqual([201, 201]);
    expect((await getLesson(teacher, lessonId)).recordings).toHaveLength(1);
  });

  it('сбой между сборкой и привязкой: файл уже готов, повтор complete только привязывает', async () => {
    const teacher = await sessionCookieFor(app(), ['teacher']);
    const lessonId = await createPastLesson(teacher);
    const videoId = await uploadedFor(teacher, lessonId, { title: 'Запись' });
    // Сборка прошла (прежний complete готовит видео), привязка не случилась.
    expect((await parts.complete(teacher, videoId)).status).toBe(201);
    expect((await getLesson(teacher, lessonId)).recordings).toEqual([]);

    const done = await completeFor(teacher, videoId);

    expect(done.status).toBe(201);
    expect((done.body as LessonDto).recordings).toHaveLength(1);
  });

  describe('продолжение загрузки', () => {
    it('тот же файл в то же занятие — та же загрузка с принятыми частями; в другое занятие — новая', async () => {
      const teacher = await sessionCookieFor(app(), ['teacher']);
      const lessonId = await createPastLesson(teacher);
      const otherLessonId = await createPastLesson(teacher);
      const videoId = await uploadedFor(teacher, lessonId);

      const again = await startFor(teacher, {
        lessonId,
        sizeBytes: SMALL_SIZE,
        fingerprint: 'fp-1',
      });
      const other = await startFor(teacher, {
        lessonId: otherLessonId,
        sizeBytes: SMALL_SIZE,
        fingerprint: 'fp-1',
      });

      expect(again.body).toMatchObject({ id: videoId, receivedParts: [1] });
      expect((other.body as VideoUploadDto).id).not.toBe(videoId);
      expect((other.body as VideoUploadDto).receivedParts).toEqual([]);
    });

    it('чужую загрузку того же файла в то же занятие не продолжают: у каждого своя', async () => {
      const first = await sessionCookieFor(app(), ['teacher']);
      const second = await sessionCookieFor(app(), ['teacher']);
      const lessonId = await createPastLesson(first);
      const videoId = await uploadedFor(first, lessonId);

      const res = await startFor(second, {
        lessonId,
        sizeBytes: SMALL_SIZE,
        fingerprint: 'fp-1',
      });

      expect((res.body as VideoUploadDto).id).not.toBe(videoId);
    });
  });
});
