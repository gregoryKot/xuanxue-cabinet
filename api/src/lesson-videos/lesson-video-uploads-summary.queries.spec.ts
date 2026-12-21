// Число загрузок записи для админа (ADR-0209) против настоящей Mongo: окно по дате
// загрузки у готовых, все незаконченные; пустая база — нули, не NaN.
import { DateTime } from 'luxon';
import { Types } from 'mongoose';
import { countRecordingUploads } from './lesson-video-uploads-summary.queries';
import { openLessonVideoDb, type LessonVideoDb } from './lesson-video.test-support';

const NOW = DateTime.utc(2026, 12, 21, 12, 0, 0);
const FROM = NOW.minus({ days: 30 });

describe('countRecordingUploads', () => {
  let db: LessonVideoDb;

  beforeAll(async () => {
    db = await openLessonVideoDb();
  }, 60_000);

  afterAll(async () => {
    await db.memory.stop();
  });

  afterEach(async () => {
    await db.clear();
  });

  async function video(
    status: 'ready' | 'uploading',
    createdAt: DateTime,
  ): Promise<void> {
    const doc = await db.model.create({
      key: `lesson-videos/${new Types.ObjectId().toString()}`,
      sizeBytes: 1,
      fingerprint: 'f',
      status,
    });
    await db.model.collection.updateOne(
      { _id: doc._id },
      { $set: { createdAt: createdAt.toJSDate() } },
    );
  }

  it('пустая база — нули', async () => {
    await expect(countRecordingUploads(db.model, FROM.toJSDate())).resolves.toEqual({
      uploaded: 0,
      pending: 0,
    });
  });

  it('готовые считаются за окно, незаконченные — все', async () => {
    await video('ready', NOW.minus({ days: 1 }));
    await video('ready', NOW.minus({ days: 29 }));
    await video('ready', NOW.minus({ days: 31 }));
    await video('uploading', NOW.minus({ days: 3 }));
    await video('uploading', NOW.minus({ days: 40 }));

    await expect(countRecordingUploads(db.model, FROM.toJSDate())).resolves.toEqual({
      uploaded: 2,
      pending: 2,
    });
  });
});
