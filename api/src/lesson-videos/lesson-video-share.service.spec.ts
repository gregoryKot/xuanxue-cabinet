// Ссылка на запись без входа (ADR-0204), сторона штата — против настоящей Mongo
// (mongodb-memory-server): атомарность выпуска токена и уникальный индекс не
// проверить моком модели.
import { Types } from 'mongoose';
import { PUBLIC_RECORDING_TOKEN_PATTERN } from '@xuanxue/shared';
import { ConflictError, NotFoundError } from '../common/errors';
import { encrypt } from '../utils/encryption';
import { LessonVideoShareService } from './lesson-video-share.service';
import { openLessonVideoDb, type LessonVideoDb } from './lesson-video.test-support';
import { PublicRecordingsService } from './public-recordings.service';

describe('LessonVideoShareService', () => {
  let db: LessonVideoDb;
  let service: LessonVideoShareService;
  let publicService: PublicRecordingsService;

  beforeAll(async () => {
    db = await openLessonVideoDb();
    service = new LessonVideoShareService(db.model, db.lessonModel, db.broadcastModel);
    publicService = new PublicRecordingsService(db.model, db.lessonModel, db.classModel, {
      signedGetUrl: () => 'https://r2.example/x',
    } as never);
  }, 60_000);

  afterAll(async () => {
    await db.memory.stop();
  });

  afterEach(async () => {
    await db.clear();
  });

  /** Видео в записи занятия: id видео и id занятия строкой. */
  async function attachedVideo(): Promise<{ id: string; lessonId: string }> {
    const id = await db.createVideo();
    return { id, lessonId: (await db.attach(id)).toString() };
  }

  it('создаёт токен нужного формата и запоминает занятие, счётчик нулевой', async () => {
    const { id, lessonId } = await attachedVideo();
    const link = await service.open(id, lessonId);
    expect(link.token).toMatch(PUBLIC_RECORDING_TOKEN_PATTERN);
    expect(link.views).toBe(0);
    expect((await db.model.findById(id).lean())?.shareLessonId?.toString()).toBe(
      lessonId,
    );
  });

  it('повторный вызов с тем же занятием отдаёт тот же токен', async () => {
    const { id, lessonId } = await attachedVideo();
    const first = await service.open(id, lessonId);
    expect((await service.open(id, lessonId)).token).toBe(first.token);
  });

  it('параллельные вызовы на одно занятие получают один токен', async () => {
    const { id, lessonId } = await attachedVideo();
    const links = await Promise.all(
      Array.from({ length: 8 }, () => service.open(id, lessonId)),
    );
    expect(new Set(links.map((link) => link.token)).size).toBe(1);
    expect((await db.model.findById(id).lean())?.shareToken).toBe(links[0]?.token);
  });

  it('параллельная перевыдача с устаревшим токеном тоже даёт один токен', async () => {
    const { id, lessonId } = await attachedVideo();
    await service.open(id, lessonId);
    const second = (await db.attach(id)).toString();
    const links = await Promise.all(
      Array.from({ length: 8 }, () => service.open(id, second)),
    );
    expect(new Set(links.map((link) => link.token)).size).toBe(1);
  });

  it('видео перенесли в другое занятие: get — токена нет, open там — новый рабочий, старый — 404', async () => {
    const { id, lessonId } = await attachedVideo();
    const old = await service.open(id, lessonId);
    // Перенос прямой записью в базу, как сделал бы учитель, поправив запись.
    await db.lessonModel.updateOne({ _id: lessonId }, { $set: { recordings: [] } });
    const second = (await db.attach(id)).toString();

    expect((await service.get(id)).token).toBeNull();
    const fresh = await service.open(id, second);

    expect(fresh.token).not.toBe(old.token);
    expect((await service.get(id)).token).toBe(fresh.token);
    await expect(publicService.get(fresh.token)).resolves.toBeDefined();
    await expect(publicService.get(old.token)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('open на занятии, где видео не стоит, — Conflict; видео нет или грузится — 404', async () => {
    const { id } = await attachedVideo();
    const foreign = (await attachedVideo()).lessonId;
    await expect(service.open(id, foreign)).rejects.toBeInstanceOf(ConflictError);
    await expect(
      service.open(id, new Types.ObjectId().toString()),
    ).rejects.toBeInstanceOf(ConflictError);
    const uploading = await db.createVideo('uploading');
    const uploadingLesson = (await db.attach(uploading)).toString();
    await expect(service.open(uploading, uploadingLesson)).rejects.toBeInstanceOf(
      NotFoundError,
    );
    await expect(
      service.open(new Types.ObjectId().toString(), foreign),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(service.open('не-id', foreign)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('ссылку успели поменять между чтением и записью — open повторяет попытку', async () => {
    const { id, lessonId } = await attachedVideo();
    const lost = jest.spyOn(db.model, 'findOneAndUpdate').mockReturnValueOnce({
      lean: () => Promise.resolve(null),
    } as never);

    const link = await service.open(id, lessonId);

    expect(lost).toHaveBeenCalledTimes(2);
    expect(link.token).toMatch(PUBLIC_RECORDING_TOKEN_PATTERN);
    lost.mockRestore();
  });

  it('open параллельно с close: ложного 404 нет', async () => {
    const { id, lessonId } = await attachedVideo();
    await service.open(id, lessonId);
    const results = await Promise.allSettled([
      service.close(id),
      service.open(id, lessonId),
    ]);
    expect(results.every((r) => r.status === 'fulfilled')).toBe(true);
  });

  it('get помечает ссылку, стоящую в посте о записи; после перевыдачи пометки нет', async () => {
    const { id, lessonId } = await attachedVideo();
    const { token } = await service.open(id, lessonId);
    const post = await db.broadcastModel.create({
      kind: 'recording',
      lessonId,
      recordingKey: id,
      channelIds: [],
      scheduledAt: new Date(),
      text: encrypt(`Запись — https://school.example/r/${token}`) ?? '',
      status: 'scheduled',
    });
    expect(await service.get(id)).toEqual({ token, views: 0, inChannelPost: true });

    await db.broadcastModel.updateOne({ _id: post._id }, { status: 'cancelled' });
    expect(await service.get(id)).toEqual({ token, views: 0 });

    await db.broadcastModel.updateOne({ _id: post._id }, { status: 'sent' });
    await service.close(id);
    await expect(service.open(id, lessonId)).resolves.toMatchObject({
      hasStaleChannelPost: true,
    });
    const reopened = await service.get(id);
    expect(reopened.inChannelPost).toBeUndefined();
    // В посте осталась мёртвая ссылка — учителю об этом говорим.
    expect(reopened.hasStaleChannelPost).toBe(true);
    await db.broadcastModel.updateOne(
      { _id: post._id },
      { text: encrypt('Запись — https://youtu.be/abc') ?? '' },
    );
    expect((await service.get(id)).hasStaleChannelPost).toBeUndefined();
  });

  it('get читает состояние без побочного эффекта', async () => {
    const { id, lessonId } = await attachedVideo();
    expect(await service.get(id)).toEqual({ token: null, views: 0 });
    expect((await db.model.findById(id).lean())?.shareToken).toBeUndefined();
    const link = await service.open(id, lessonId);
    expect(await service.get(id)).toEqual(link);
  });

  it('закрытие снимает токен и занятие, оставляет счётчик; новый токен другой', async () => {
    const { id, lessonId } = await attachedVideo();
    const first = await service.open(id, lessonId);
    await db.model.updateOne({ _id: id }, { $set: { shareViews: 3 } });

    await service.close(id);
    const closed = await db.model.findById(id).lean();
    expect(closed?.shareToken).toBeUndefined();
    expect(closed?.shareLessonId).toBeUndefined();
    expect(closed?.shareViews).toBe(3);

    const second = await service.open(id, lessonId);
    expect(second.token).not.toBe(first.token);
    expect(second.views).toBe(3);
  });

  it('close: повтор не ошибка, неизвестное видео и не-id — 404', async () => {
    const { id } = await attachedVideo();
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
