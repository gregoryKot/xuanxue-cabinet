// Запись по ссылке без входа (ADR-0204), ветки, которые e2e не трогает: против
// настоящей Mongo (mongodb-memory-server).
import { Logger } from '@nestjs/common';
import { DateTime } from 'luxon';
import { Types } from 'mongoose';
import { PUBLIC_RECORDING_NOT_FOUND_MESSAGE } from '@xuanxue/shared';
import { NotFoundError } from '../common/errors';
import type { FileStoreService } from '../storage/file-store.service';
import { LessonVideoShareService } from './lesson-video-share.service';
import { openLessonVideoDb, type LessonVideoDb } from './lesson-video.test-support';
import { PublicRecordingsService } from './public-recordings.service';

const NOW = DateTime.utc(2026, 10, 10, 12);

describe('PublicRecordingsService', () => {
  let db: LessonVideoDb;
  let share: LessonVideoShareService;
  let service: PublicRecordingsService;
  const signedGetUrl = jest.fn(
    (key: string, _ttl: number, _now: DateTime) => `https://r2.example/${key}`,
  );
  const fileStore = { signedGetUrl } as unknown as FileStoreService;

  beforeAll(async () => {
    db = await openLessonVideoDb();
    share = new LessonVideoShareService(db.model, db.lessonModel, db.broadcastModel);
    service = new PublicRecordingsService(
      db.model,
      db.lessonModel,
      db.classModel,
      fileStore,
    );
  }, 60_000);

  afterAll(async () => {
    await db.memory.stop();
  });

  afterEach(async () => {
    await db.clear();
  });

  /** Видео в занятии с открытой ссылкой; возвращает токен и id. */
  async function sharedVideo(): Promise<{
    token: string;
    id: string;
    lessonId: Types.ObjectId;
  }> {
    const id = await db.createVideo();
    const lessonId = await db.attach(id);
    return { token: (await share.open(id, lessonId.toString())).token, id, lessonId };
  }

  async function expectNotFound(promise: Promise<unknown>): Promise<void> {
    const error: unknown = await promise.catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NotFoundError);
    expect((error as NotFoundError).message).toBe(PUBLIC_RECORDING_NOT_FOUND_MESSAGE);
  }

  it('значения собраны верно: название класса, тема, начало, пустое название записи', async () => {
    const { token, lessonId } = await sharedVideo();
    // Схема пустое название не пускает, но у старых записей оно бывало.
    await db.lessonModel.updateOne(
      { _id: lessonId },
      { $set: { 'recordings.0.title': '' } },
    );
    expect(await service.get(token)).toEqual({
      title: '',
      className: 'Тайцзи',
      topic: 'Тема',
      startsAt: '2026-10-05T16:00:00.000Z',
      hasPoster: false,
    });
  });

  it('токен на видео, которое снова стало uploading, — 404', async () => {
    const { token, id } = await sharedVideo();
    await db.model.updateOne({ _id: id }, { $set: { status: 'uploading' } });
    await expectNotFound(service.get(token));
  });

  it('занятие с несуществующим классом — 404', async () => {
    const { token, lessonId } = await sharedVideo();
    await db.lessonModel.updateOne(
      { _id: lessonId },
      { $set: { classId: new Types.ObjectId() } },
    );
    await expectNotFound(service.get(token));
  });

  it('видео сняли с занятия — 404; поставили в другое — ссылка не оживает', async () => {
    const { token, id, lessonId } = await sharedVideo();
    await db.lessonModel.updateOne({ _id: lessonId }, { $set: { recordings: [] } });
    await expectNotFound(service.get(token));
    await db.attach(id);
    await expectNotFound(service.get(token));
    await expectNotFound(service.signedUrl(token, NOW, { download: false }));
  });

  it('публичная ссылка R2 живёт час, не дольше: на этом держится «закрыть — за час» (ADR-0204)', async () => {
    const { token } = await sharedVideo();
    signedGetUrl.mockClear();

    await service.signedUrl(token, NOW, { download: false });

    expect(signedGetUrl).toHaveBeenCalledWith(expect.any(String), 3600, NOW, undefined);
  });

  it('сбой счётчика просмотров не роняет запрос, но попадает в error-лог', async () => {
    const { token } = await sharedVideo();
    const update = jest
      .spyOn(db.model, 'updateOne')
      .mockImplementationOnce((() => Promise.reject(new Error('mongo упала'))) as never);
    const logged = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    await expect(service.countView(token)).resolves.toBeUndefined();
    expect(logged).toHaveBeenCalledWith(expect.stringContaining('mongo упала'));
    update.mockRestore();
    logged.mockRestore();
  });

  it('просмотры считаются', async () => {
    const { token, id } = await sharedVideo();
    await service.countView(token);
    await service.countView(token);
    expect((await db.model.findById(id).lean())?.shareViews).toBe(2);
  });
});
