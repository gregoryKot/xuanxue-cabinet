// e2e записи занятия по ссылке без входа (ADR-0204), сторона штата: открыть ссылку со
// страницы занятия, закрыть, перевыпустить. Зритель — public-recordings.e2e-spec.ts.
import type { LessonVideoShareLinkDto } from '@xuanxue/shared';
import { LESSON_VIDEO_NOT_ATTACHED_MESSAGE } from '@xuanxue/shared';
import type { TestApp } from './e2e-support/create-app';
import { sessionCookieFor } from './e2e-support/http';
import {
  bootPublicRecordingApp,
  createPublicRecordingHelpers,
  NOT_FOUND_BODY,
} from './e2e-support/public-recordings-fixtures';

describe('Ссылка на запись занятия: штат (e2e, ADR-0204)', () => {
  let testApp: TestApp;
  const h = createPublicRecordingHelpers(() => testApp);
  const { parts, staffRequest, publicGet, state, createLesson, sharedRecording } = h;
  const { addRecording, notFoundBody } = h;

  beforeAll(async () => {
    testApp = await bootPublicRecordingApp();
  }, 60_000);

  afterAll(async () => {
    await testApp.close();
  });

  afterEach(h.clearLessons);

  it('после DELETE + POST токен другой, старый мёртв навсегда', async () => {
    const teacher = await sessionCookieFor(testApp.app, ['teacher']);
    const { link, videoId, lessonId } = await sharedRecording(teacher);
    expect((await staffRequest(teacher, 'delete', videoId)).status).toBe(204);
    expect(await state(teacher, videoId)).toEqual({ token: null, views: 0 });

    const next = (await staffRequest(teacher, 'post', videoId, { lessonId }))
      .body as LessonVideoShareLinkDto;

    expect(next.token).not.toBe(link.token);
    expect((await publicGet(next.token)).status).toBe(200);
    expect(notFoundBody(await publicGet(link.token))).toEqual(NOT_FOUND_BODY);
  });

  it('открыть можно только на занятии, где видео стоит: чужое занятие — 409, кривое тело — 400, недогруженное — 404', async () => {
    const teacher = await sessionCookieFor(testApp.app, ['teacher']);
    const { videoId } = await sharedRecording(teacher);
    const foreign = (await createLesson(teacher)).lessonId;
    const res = await staffRequest(teacher, 'post', videoId, { lessonId: foreign });
    expect(res.status).toBe(409);
    expect((res.body as { message: string }).message).toBe(
      LESSON_VIDEO_NOT_ATTACHED_MESSAGE,
    );

    expect((await staffRequest(teacher, 'post', videoId)).status).toBe(400);
    expect((await staffRequest(teacher, 'post', videoId, { lessonId: 'x' })).status).toBe(
      400,
    );

    const upload = await parts.start(teacher, 10);
    const uploadingId = (upload.body as { id: string }).id;
    expect(
      (await staffRequest(teacher, 'post', uploadingId, { lessonId: foreign })).status,
    ).toBe(404);
  });

  it('открытие с другого занятия перевыпускает токен: старая ссылка умирает', async () => {
    const teacher = await sessionCookieFor(testApp.app, ['teacher']);
    const { link, videoId, lessonId } = await sharedRecording(teacher);
    const second = (await createLesson(teacher)).lessonId;
    await addRecording(teacher, second, { title: 'Запись 2', videoId });

    const again = await staffRequest(teacher, 'post', videoId, { lessonId });
    expect((again.body as LessonVideoShareLinkDto).token).toBe(link.token);
    const moved = await staffRequest(teacher, 'post', videoId, { lessonId: second });
    const fresh = moved.body as LessonVideoShareLinkDto;

    expect(fresh.token).not.toBe(link.token);
    expect((await publicGet(fresh.token)).status).toBe(200);
    expect(notFoundBody(await publicGet(link.token))).toEqual(NOT_FOUND_BODY);
  });

  it('ученик и гость не читают, не открывают и не закрывают ссылку', async () => {
    const teacher = await sessionCookieFor(testApp.app, ['teacher']);
    const student = await sessionCookieFor(testApp.app, []);
    const { link, videoId, lessonId } = await sharedRecording(teacher);

    for (const method of ['get', 'post', 'delete'] as const) {
      const body = { lessonId };
      expect((await staffRequest(student, method, videoId, body)).status).toBe(403);
      expect((await staffRequest(undefined, method, videoId, body)).status).toBe(401);
    }
    expect((await publicGet(link.token)).status).toBe(200);
  });

  it('помощник учителя открывает ссылку, повтор отдаёт тот же токен', async () => {
    const assistant = await sessionCookieFor(testApp.app, ['assistant']);
    const teacher = await sessionCookieFor(testApp.app, ['teacher']);
    const { link, videoId, lessonId } = await sharedRecording(teacher);

    const again = await staffRequest(assistant, 'post', videoId, { lessonId });

    expect(again.status).toBe(200);
    expect((again.body as LessonVideoShareLinkDto).token).toBe(link.token);
  });
});
