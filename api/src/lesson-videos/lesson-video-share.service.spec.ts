// Ссылка на запись без входа (ADR-0204), сторона штата — против настоящей Mongo
// (mongodb-memory-server): атомарность создания токена и уникальный индекс не
// проверить моком модели.
import { Types, type Connection, type Model } from 'mongoose';
import { PUBLIC_RECORDING_TOKEN_PATTERN } from '@xuanxue/shared';
import { NotFoundError } from '../common/errors';
import { openMemoryMongo, type MemoryMongo } from '../test-support/mongo-memory';
import { LessonVideoShareService } from './lesson-video-share.service';
import { LessonVideoRecord, LessonVideoSchema } from './lesson-video.schema';

describe('LessonVideoShareService', () => {
  let memory: MemoryMongo;
  let connection: Connection;
  let model: Model<LessonVideoRecord>;
  let service: LessonVideoShareService;

  beforeAll(async () => {
    memory = await openMemoryMongo();
    connection = memory.connection;
    model = connection.model<LessonVideoRecord>(
      LessonVideoRecord.name,
      LessonVideoSchema,
    );
    service = new LessonVideoShareService(model);
  }, 60_000);

  afterAll(async () => {
    await memory.stop();
  });

  afterEach(async () => {
    await model.deleteMany({});
  });

  async function createVideo(status: 'ready' | 'uploading' = 'ready'): Promise<string> {
    const doc = await model.create({
      key: `lesson-videos/${new Types.ObjectId().toString()}`,
      sizeBytes: 10,
      fingerprint: 'f',
      status,
      contentType: 'video/mp4',
    });
    return doc._id.toString();
  }

  it('создаёт токен нужного формата, счётчик нулевой', async () => {
    const id = await createVideo();
    const link = await service.open(id);
    expect(link.token).toMatch(PUBLIC_RECORDING_TOKEN_PATTERN);
    expect(link.views).toBe(0);
  });

  it('повторный вызов отдаёт тот же токен', async () => {
    const id = await createVideo();
    const first = await service.open(id);
    expect((await service.open(id)).token).toBe(first.token);
  });

  it('два одновременных вызова получают один и тот же токен', async () => {
    const id = await createVideo();
    const links = await Promise.all(Array.from({ length: 8 }, () => service.open(id)));
    expect(new Set(links.map((link) => link.token)).size).toBe(1);
    const stored = await model.findById(id).lean();
    expect(stored?.shareToken).toBe(links[0]?.token);
  });

  it('закрытие снимает токен и оставляет счётчик, новый токен другой', async () => {
    const id = await createVideo();
    const first = await service.open(id);
    await model.updateOne({ _id: id }, { $set: { shareViews: 3 } });

    await service.close(id);
    const closed = await model.findById(id).lean();
    expect(closed?.shareToken).toBeUndefined();
    expect(closed?.shareViews).toBe(3);

    const second = await service.open(id);
    expect(second.token).not.toBe(first.token);
    expect(second.views).toBe(3);
  });

  it('повторное закрытие не ошибка', async () => {
    const id = await createVideo();
    await service.close(id);
    await expect(service.close(id)).resolves.toBeUndefined();
  });

  it('недогруженному видео ссылку не выдаём, неизвестному и кривому id — тоже 404', async () => {
    await expect(service.open(await createVideo('uploading'))).rejects.toBeInstanceOf(
      NotFoundError,
    );
    await expect(service.open(new Types.ObjectId().toString())).rejects.toBeInstanceOf(
      NotFoundError,
    );
    await expect(service.open('не-id')).rejects.toBeInstanceOf(NotFoundError);
    await expect(service.close(new Types.ObjectId().toString())).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('уникальный индекс: два видео с одним токеном не сохраняются', async () => {
    const a = await createVideo();
    const b = await createVideo();
    await model.updateOne({ _id: a }, { $set: { shareToken: 'x'.repeat(32) } });
    await expect(
      model.updateOne({ _id: b }, { $set: { shareToken: 'x'.repeat(32) } }),
    ).rejects.toMatchObject({ code: 11000 });
  });
});
