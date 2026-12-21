// Ссылка на запись без входа (ADR-0204), сторона штата — против настоящей Mongo
// (mongodb-memory-server): атомарность создания токена и уникальный индекс не
// проверить моком модели.
import { Types } from 'mongoose';
import { PUBLIC_RECORDING_TOKEN_PATTERN } from '@xuanxue/shared';
import { ConflictError, NotFoundError } from '../common/errors';
import { LessonVideoShareService } from './lesson-video-share.service';
import { openLessonVideoDb, type LessonVideoDb } from './lesson-video.test-support';

describe('LessonVideoShareService', () => {
  let db: LessonVideoDb;
  let service: LessonVideoShareService;

  beforeAll(async () => {
    db = await openLessonVideoDb();
    service = new LessonVideoShareService(db.model, db.lessonModel);
  }, 60_000);

  afterAll(async () => {
    await db.memory.stop();
  });

  afterEach(async () => {
    await db.clear();
  });

  async function attachedVideo(): Promise<string> {
    const id = await db.createVideo();
    await db.attach(id);
    return id;
  }

  it('создаёт токен нужного формата и запоминает занятие, счётчик нулевой', async () => {
    const id = await db.createVideo();
    const lessonId = await db.attach(id);
    const link = await service.open(id);
    expect(link.token).toMatch(PUBLIC_RECORDING_TOKEN_PATTERN);
    expect(link.views).toBe(0);
    const stored = await db.model.findById(id).lean();
    expect(stored?.shareLessonId?.toString()).toBe(lessonId.toString());
  });

  it('если видео стоит в нескольких занятиях — берётся самое раннее', async () => {
    const id = await db.createVideo();
    const later = await db.attach(id);
    await db.lessonModel.updateOne(
      { _id: later },
      { $set: { startsAt: new Date('2026-12-01T10:00:00.000Z') } },
    );
    const earlier = await db.attach(id);
    await service.open(id);
    expect((await db.model.findById(id).lean())?.shareLessonId?.toString()).toBe(
      earlier.toString(),
    );
  });

  it('повторный вызов отдаёт тот же токен', async () => {
    const id = await attachedVideo();
    const first = await service.open(id);
    expect((await service.open(id)).token).toBe(first.token);
  });

  it('два одновременных вызова получают один и тот же токен', async () => {
    const id = await attachedVideo();
    const links = await Promise.all(Array.from({ length: 8 }, () => service.open(id)));
    expect(new Set(links.map((link) => link.token)).size).toBe(1);
    expect((await db.model.findById(id).lean())?.shareToken).toBe(links[0]?.token);
  });

  it('open параллельно с close: ложного 404 нет, итог — открытая или закрытая ссылка', async () => {
    const id = await attachedVideo();
    await service.open(id);
    const results = await Promise.allSettled([service.close(id), service.open(id)]);
    expect(results.every((r) => r.status === 'fulfilled')).toBe(true);
  });

  it('видео не в записи занятия — Conflict, видео нет или грузится — 404', async () => {
    await expect(service.open(await db.createVideo())).rejects.toBeInstanceOf(
      ConflictError,
    );
    const uploading = await db.createVideo('uploading');
    await db.attach(uploading);
    await expect(service.open(uploading)).rejects.toBeInstanceOf(NotFoundError);
    await expect(service.open(new Types.ObjectId().toString())).rejects.toBeInstanceOf(
      NotFoundError,
    );
    await expect(service.open('не-id')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('get читает состояние без побочного эффекта', async () => {
    const id = await attachedVideo();
    expect(await service.get(id)).toEqual({ token: null, views: 0 });
    expect((await db.model.findById(id).lean())?.shareToken).toBeUndefined();
    const link = await service.open(id);
    expect(await service.get(id)).toEqual(link);
  });

  it('закрытие снимает токен и занятие, оставляет счётчик; новый токен другой', async () => {
    const id = await attachedVideo();
    const first = await service.open(id);
    await db.model.updateOne({ _id: id }, { $set: { shareViews: 3 } });

    await service.close(id);
    const closed = await db.model.findById(id).lean();
    expect(closed?.shareToken).toBeUndefined();
    expect(closed?.shareLessonId).toBeUndefined();
    expect(closed?.shareViews).toBe(3);

    const second = await service.open(id);
    expect(second.token).not.toBe(first.token);
    expect(second.views).toBe(3);
  });

  it('close: повтор не ошибка, неизвестное видео и не-id — 404', async () => {
    const id = await attachedVideo();
    await service.close(id);
    await expect(service.close(id)).resolves.toBeUndefined();
    await expect(service.close(new Types.ObjectId().toString())).rejects.toBeInstanceOf(
      NotFoundError,
    );
    await expect(service.close('не-id')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('уникальный индекс: два видео с одним токеном не сохраняются', async () => {
    const a = await db.createVideo();
    const b = await db.createVideo();
    await db.model.updateOne({ _id: a }, { $set: { shareToken: 'x'.repeat(32) } });
    await expect(
      db.model.updateOne({ _id: b }, { $set: { shareToken: 'x'.repeat(32) } }),
    ).rejects.toMatchObject({ code: 11000 });
  });
});
