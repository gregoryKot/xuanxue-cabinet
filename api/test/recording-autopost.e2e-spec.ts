// e2e: запись файлом без внешней ссылки сама уходит в каналы группы с нашей ссылкой
// без входа (ADR-0212). Путь целиком: загрузка → complete → рассылка → зритель.
import request from 'supertest';
import type { LessonDto, LessonVideoShareStateDto } from '@xuanxue/shared';
import { Types } from 'mongoose';
import { decrypt } from '../src/utils/encryption';
import { sessionCookieFor, withCsrf } from './e2e-support/http';
import { useRecordingUploadsApp } from './e2e-support/recording-uploads-fixtures';

describe('Рассылка записи файлом (e2e, ADR-0212)', () => {
  const { app, lessons, parts, completeFor, uploadedFor } = useRecordingUploadsApp();

  afterEach(async () => {
    await lessons.channelModel().deleteMany({});
    await lessons.deliveryModel().deleteMany({});
  });

  it('complete заводит пост с адресом /r/<токен>, по нему запись открывается без входа', async () => {
    const teacher = await sessionCookieFor(app(), ['teacher']);
    const classId = await lessons.createSendableClass();
    const created = await lessons.postLesson(teacher, {
      classId,
      startsAt: '2026-09-03T16:00:00Z',
    });
    const lessonId = (created.body as LessonDto).id;
    const videoId = await uploadedFor(teacher, lessonId, { title: 'Разминка' });

    const done = await completeFor(teacher, videoId);
    expect((await completeFor(teacher, videoId)).status).toBe(201);

    const posts = await lessons
      .broadcastModel()
      .find({ lessonId: new Types.ObjectId(lessonId), kind: 'recording' })
      .lean();
    expect(posts).toHaveLength(1);
    const text = decrypt(posts[0]?.text) ?? '';
    const token = /http:\/\/localhost:3000\/r\/([\w-]+)/.exec(text)?.[1] ?? '';
    expect(token).not.toBe('');
    const viewed = await request(parts.server()).get(`/api/public/recordings/${token}`);
    expect(viewed.status).toBe(200);
    expect(viewed.body).toMatchObject({ title: 'Разминка' });

    // Служебная отметка и токен в занятии не отдаются; ученику — тоже.
    expect(JSON.stringify(done.body)).not.toContain('autoPost');
    expect(JSON.stringify(done.body)).not.toContain(token);
    const student = await sessionCookieFor(app(), []);
    const archive = await request(parts.server())
      .get('/api/me/lessons/archive')
      .set('Cookie', student);
    expect(JSON.stringify(archive.body)).not.toContain(token);
    const state = await request(parts.server())
      .get(`/api/lesson-videos/${videoId}/share-link`)
      .set('Cookie', teacher);
    expect(state.body as LessonVideoShareStateDto).toMatchObject({
      token,
      inChannelPost: true,
    });
  });

  async function teacherLesson(): Promise<{ teacher: string; lessonId: string }> {
    const teacher = await sessionCookieFor(app(), ['teacher']);
    const classId = await lessons.createSendableClass();
    const created = await lessons.postLesson(teacher, {
      classId,
      startsAt: '2026-09-03T16:00:00Z',
    });
    return { teacher, lessonId: (created.body as LessonDto).id };
  }

  const postsOf = (lessonId: string) =>
    lessons
      .broadcastModel()
      .find({ lessonId: new Types.ObjectId(lessonId), kind: 'recording' })
      .lean();

  it('ссылка уже занята другой записью — 409 и второго поста с ней нет', async () => {
    const { teacher, lessonId } = await teacherLesson();
    const url = 'https://youtu.be/abc';
    await withCsrf(request(parts.server()).post(`/api/lessons/${lessonId}/recording`))
      .set('Cookie', teacher)
      .send({ url });
    const videoId = await uploadedFor(teacher, lessonId, { url });

    expect((await completeFor(teacher, videoId)).status).toBe(409);

    await expect(postsOf(lessonId)).resolves.toHaveLength(1);
  });

  it('holdPost: запись встала, поста и ссылки без входа нет', async () => {
    const { teacher, lessonId } = await teacherLesson();
    const videoId = await uploadedFor(teacher, lessonId, { holdPost: true });

    const done = await completeFor(teacher, videoId);

    expect((done.body as LessonDto).recordings).toHaveLength(1);
    await expect(postsOf(lessonId)).resolves.toEqual([]);
    const state = await request(parts.server())
      .get(`/api/lesson-videos/${videoId}/share-link`)
      .set('Cookie', teacher);
    expect((state.body as LessonVideoShareStateDto).token).toBeNull();
  });
});
