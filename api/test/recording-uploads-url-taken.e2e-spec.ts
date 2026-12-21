// e2e: в занятии уже есть запись-ссылка, а файл грузят с той же ссылкой. `addRecording`
// молча ничего не добавляет, поэтому `complete` обязан ответить 409, а не успехом:
// иначе готовое видео осталось бы без записи и ушло к уборщику сирот (ревью ADR-0207).
import request from 'supertest';
import { RECORDING_URL_TAKEN_MESSAGE } from '../src/lessons/lesson-recording-uploads.service';
import { sessionCookieFor, withCsrf } from './e2e-support/http';
import { useRecordingUploadsApp } from './e2e-support/recording-uploads-fixtures';

const TAKEN_URL = 'https://zoom.example/rec';

describe('Загрузка записи с занятой ссылкой (e2e, ADR-0207)', () => {
  const { app, parts, createPastLesson, completeFor, uploadedFor, getLesson } =
    useRecordingUploadsApp();

  it('ссылка уже в занятии: complete отвечает 409 с понятным текстом, занятие не меняется', async () => {
    const teacher = await sessionCookieFor(app(), ['teacher']);
    const lessonId = await createPastLesson(teacher);
    const added = await withCsrf(
      request(parts.server()).post(`/api/lessons/${lessonId}/recording`),
    )
      .set('Cookie', teacher)
      .send({ title: 'Ссылка', url: TAKEN_URL });
    expect(added.status).toBeLessThan(300);
    const before = (await getLesson(teacher, lessonId)).recordings;
    const videoId = await uploadedFor(teacher, lessonId, { url: TAKEN_URL });

    const done = await completeFor(teacher, videoId);

    expect(done.status).toBe(409);
    expect((done.body as { message: string }).message).toBe(RECORDING_URL_TAKEN_MESSAGE);
    expect((await getLesson(teacher, lessonId)).recordings).toEqual(before);
  });
});
