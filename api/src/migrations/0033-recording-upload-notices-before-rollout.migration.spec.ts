// Миграция 0033 против настоящей Mongo: документы кладём коллекцией напрямую, как они
// лежат на проде, результат читаем моделью видео (read-after-write).
import { Types, type Connection, type Model } from 'mongoose';
import {
  LessonVideoRecord,
  LessonVideoSchema,
} from '../lesson-videos/lesson-video.schema';
import { openMemoryMongo, type MemoryMongo } from '../test-support/mongo-memory';
import { recordingUploadNoticesBeforeRollout } from './0033-recording-upload-notices-before-rollout.migration';

const HOUR_MS = 3_600_000;

describe('Миграция 0033-recording-upload-notices-before-rollout', () => {
  let memory: MemoryMongo;
  let connection: Connection;
  let videos: Model<LessonVideoRecord>;

  function db() {
    if (!connection.db) throw new Error('тестовое соединение с БД ещё не готово');
    return connection.db;
  }

  beforeAll(async () => {
    memory = await openMemoryMongo();
    connection = memory.connection;
    videos = connection.model<LessonVideoRecord>(
      LessonVideoRecord.name,
      LessonVideoSchema,
    );
  }, 60_000);

  afterAll(async () => {
    await memory.stop();
  });

  beforeEach(async () => {
    await db().collection('lesson_videos').deleteMany({});
  });

  async function insert(fields: Record<string, unknown>): Promise<Types.ObjectId> {
    const _id = new Types.ObjectId();
    await db()
      .collection('lesson_videos')
      .insertOne({ _id, createdAt: new Date(), updatedAt: new Date(), ...fields });
    return _id;
  }

  async function marks(id: Types.ObjectId) {
    const doc = await videos
      .findById(id, { readyNoticeAt: 1, stalledNoticeAt: 1 })
      .lean<{ readyNoticeAt?: Date; stalledNoticeAt?: Date }>();
    return { ready: doc?.readyNoticeAt, stalled: doc?.stalledNoticeAt };
  }

  it('готовые и давно брошенные помечает, идущие и собранные в R2 — нет', async () => {
    const old = new Date(Date.now() - HOUR_MS);
    const ready = await insert({ status: 'ready' });
    const abandoned = await insert({ status: 'uploading', updatedAt: old });
    const running = await insert({ status: 'uploading' });
    const assembled = await insert({
      status: 'uploading',
      updatedAt: old,
      r2CompletedAt: old,
    });

    const log = await recordingUploadNoticesBeforeRollout.up(db());

    expect((await marks(ready)).ready).toBeInstanceOf(Date);
    expect((await marks(abandoned)).stalled).toBeInstanceOf(Date);
    expect((await marks(running)).stalled).toBeUndefined();
    expect((await marks(assembled)).stalled).toBeUndefined();
    expect(log).toEqual([
      'готовых загрузок помечено объявленными: 1',
      'брошенных загрузок помечено объявленными: 1',
    ]);
  });

  it('уже стоящую отметку не двигает, второй прогон ничего не меняет', async () => {
    const earlier = new Date(Date.now() - 2 * HOUR_MS);
    const id = await insert({ status: 'ready', readyNoticeAt: earlier });

    const log = await recordingUploadNoticesBeforeRollout.up(db());

    expect((await marks(id)).ready).toEqual(earlier);
    expect(log[0]).toBe('готовых загрузок помечено объявленными: 0');
  });
});
