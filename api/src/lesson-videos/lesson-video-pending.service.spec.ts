// Список и отмена незаконченных загрузок записи (ADR-0209) против настоящей Mongo.
// Отмена идёт общим кодом сброса: multipart прерывается, объект уходит в журнал сирот.
import { DateTime } from 'luxon';
import { Types } from 'mongoose';
import { NotFoundError } from '../common/errors';
import type { MultipartStoreService } from '../storage/multipart-store.service';
import type { ObjectHeadService } from '../storage/object-head.service';
import type { StorageOrphansService } from '../storage/storage-orphans.service';
import { VideoUploadsService } from '../video-uploads/video-uploads.service';
import { LessonVideoPendingService } from './lesson-video-pending.service';
import { openLessonVideoDb, type LessonVideoDb } from './lesson-video.test-support';

const NOW = DateTime.utc(2026, 12, 21, 12, 0, 0);

describe('LessonVideoPendingService', () => {
  let db: LessonVideoDb;
  let service: LessonVideoPendingService;
  let abortMultipartUpload: jest.Mock;
  let removeNow: jest.Mock;
  const me = new Types.ObjectId();
  const other = new Types.ObjectId();
  const lessonId = new Types.ObjectId();

  beforeAll(async () => {
    db = await openLessonVideoDb();
    abortMultipartUpload = jest.fn().mockResolvedValue(undefined);
    removeNow = jest.fn().mockResolvedValue(undefined);
    const uploads = new VideoUploadsService(
      { abortMultipartUpload } as unknown as MultipartStoreService,
      {} as ObjectHeadService,
      { removeNow } as unknown as StorageOrphansService,
    );
    service = new LessonVideoPendingService(db.model, uploads);
  }, 60_000);

  afterAll(async () => {
    await db.memory.stop();
  });

  beforeEach(() => {
    abortMultipartUpload.mockClear();
    removeNow.mockClear();
  });

  afterEach(async () => {
    await db.clear();
  });

  async function upload(
    fields: Record<string, unknown> = {},
    updatedAt: DateTime = NOW,
  ): Promise<string> {
    const doc = await db.model.create({
      key: `lesson-videos/${new Types.ObjectId().toString()}`,
      sizeBytes: 100,
      fingerprint: 'secret-fingerprint',
      status: 'uploading',
      uploadId: 'r2-upload',
      createdBy: me,
      lessonId,
      parts: [{ n: 1, etag: 'etag-1' }],
      ...fields,
    });
    await db.model.collection.updateOne(
      { _id: doc._id },
      { $set: { updatedAt: updatedAt.toJSDate() } },
    );
    return doc._id.toString();
  }

  describe('list', () => {
    it('отдаёт только свои незаконченные загрузки с занятием, свежие первыми', async () => {
      const older = await upload({}, NOW.minus({ hours: 2 }));
      const newer = await upload({ title: 'Разбор' }, NOW.minus({ hours: 1 }));
      await upload({ createdBy: other });
      await upload({ status: 'ready' });
      await upload({ lessonId: undefined });
      await upload({ r2CompletedAt: new Date() });

      const list = await service.list(me.toString(), {});

      expect(list.map((item) => item.id)).toEqual([newer, older]);
      expect(list[0]).toMatchObject({
        lessonId: lessonId.toString(),
        title: 'Разбор',
        sizeBytes: 100,
        receivedParts: [1],
      });
    });

    it('фильтр по занятию и лимит', async () => {
      await upload();
      const elsewhere = await upload({ lessonId: new Types.ObjectId() });
      await upload();

      const byLesson = await service.list(me.toString(), {
        lessonId: lessonId.toString(),
      });
      const limited = await service.list(me.toString(), { limit: 1 });

      expect(byLesson).toHaveLength(2);
      expect(byLesson.map((item) => item.id)).not.toContain(elsewhere);
      expect(limited).toHaveLength(1);
    });
  });

  describe('cancel', () => {
    it('прерывает multipart, отдаёт объект журналу сирот и удаляет документ', async () => {
      const id = await upload();

      await service.cancel(id, me.toString(), NOW);

      expect(abortMultipartUpload).toHaveBeenCalledWith(
        expect.stringMatching(/^lesson-videos\//),
        'r2-upload',
        NOW,
      );
      expect(removeNow).toHaveBeenCalledTimes(1);
      await expect(db.model.countDocuments({})).resolves.toBe(0);
    });

    it('документ забран раньше, чем тронут R2: идущий рядом complete не найдёт загрузку', async () => {
      const id = await upload();
      let leftWhenAborted = -1;
      abortMultipartUpload.mockImplementationOnce(async () => {
        leftWhenAborted = await db.model.countDocuments({ _id: id });
      });

      await service.cancel(id, me.toString(), NOW);

      expect(leftWhenAborted).toBe(0);
    });

    it('сбой прерывания в R2 не мешает убрать документ', async () => {
      const id = await upload();
      abortMultipartUpload.mockRejectedValueOnce(new Error('r2 недоступен'));

      await service.cancel(id, me.toString(), NOW);

      await expect(db.model.countDocuments({})).resolves.toBe(0);
    });

    it.each([
      ['чужая', { createdBy: other }],
      ['готовая', { status: 'ready' }],
      ['без занятия (старый путь)', { lessonId: undefined }],
      ['уже собрана в R2 (идёт к готовой)', { r2CompletedAt: new Date() }],
    ])('%s — 404, ничего не удалено', async (_name, fields) => {
      const id = await upload(fields);

      await expect(service.cancel(id, me.toString(), NOW)).rejects.toBeInstanceOf(
        NotFoundError,
      );
      await expect(db.model.countDocuments({})).resolves.toBe(1);
      expect(removeNow).not.toHaveBeenCalled();
    });

    it('не id и несуществующий id — 404; повтор после отмены тоже 404', async () => {
      const id = await upload();
      await service.cancel(id, me.toString(), NOW);

      for (const missing of ['не-id', new Types.ObjectId().toString(), id]) {
        await expect(service.cancel(missing, me.toString(), NOW)).rejects.toBeInstanceOf(
          NotFoundError,
        );
      }
    });
  });
});
