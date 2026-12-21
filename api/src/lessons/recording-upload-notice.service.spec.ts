// Шаг «итог загрузки записи» (ADR-0210) против настоящей Mongo; бот — фейковый порт.
// Главное, что здесь проверяется: «ровно одно сообщение» держит атомарная отметка в базе
// (два тика одновременно, повтор после сбоя), а не память процесса.
import { Logger } from '@nestjs/common';
import { DateTime } from 'luxon';
import { Types } from 'mongoose';
import { LIST_LIMIT_MAX } from '@xuanxue/shared';
import {
  openLessonVideoDb,
  type LessonVideoDb,
} from '../lesson-videos/lesson-video.test-support';
import { RecordingUploadNoticeService } from './recording-upload-notice.service';
import type { RecordingUploadNotifier } from './recording-upload-notifier';

const NOW = DateTime.utc(2026, 12, 22, 12, 0, 0);
const OWNER = new Types.ObjectId();
const OTHER_OWNER = new Types.ObjectId();
const PART = 8 * 1024 * 1024;

interface VideoSeed {
  status?: 'ready' | 'uploading';
  lessonId?: Types.ObjectId | null;
  createdBy?: Types.ObjectId;
  uploadMinutes?: number;
  completedMinutesAgo?: number;
  idleMinutes?: number;
  parts?: number;
  r2Completed?: boolean;
}

interface StoredVideo {
  readyNoticeAt?: Date;
  stalledNoticeAt?: Date;
  updatedAt: Date;
}

describe('RecordingUploadNoticeService', () => {
  let db: LessonVideoDb;
  let service: RecordingUploadNoticeService;
  let hasChat: jest.Mock;
  let notifyReady: jest.Mock;
  let notifyStalled: jest.Mock;
  let errorLog: jest.SpyInstance;

  beforeAll(async () => {
    db = await openLessonVideoDb();
  }, 60_000);

  afterAll(async () => {
    await db.memory.stop();
  });

  beforeEach(() => {
    hasChat = jest.fn().mockResolvedValue(true);
    notifyReady = jest.fn().mockResolvedValue(true);
    notifyStalled = jest.fn().mockResolvedValue(true);
    const notifier: RecordingUploadNotifier = { hasChat, notifyReady, notifyStalled };
    service = new RecordingUploadNoticeService(
      db.model,
      db.lessonModel,
      db.classModel,
      notifier,
    );
    errorLog = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await db.clear();
  });

  async function lessonAt(
    startsAt: DateTime,
    videoIds: string[] = [],
  ): Promise<Types.ObjectId> {
    const cls = await db.classModel.create({
      title: 'Тайцзи',
      format: 'online',
      tz: 'Asia/Jerusalem',
    });
    const lesson = await db.lessonModel.create({
      classId: cls._id,
      startsAt: startsAt.toJSDate(),
      durationMin: 60,
      recordings: videoIds.map((videoId) => ({ title: 'Запись', videoId })),
    });
    return lesson._id;
  }

  /** Документ пишем мимо mongoose: `createdAt`/`updatedAt` нужны точные. */
  async function seedVideo(lessonId: Types.ObjectId | null, seed: VideoSeed = {}) {
    const {
      status = 'ready',
      createdBy = OWNER,
      uploadMinutes = 20,
      completedMinutesAgo = 1,
      idleMinutes = 45,
      parts = 5,
      r2Completed = false,
    } = seed;
    const _id = new Types.ObjectId();
    const completedAt = NOW.minus({ minutes: completedMinutesAgo });
    const isReady = status === 'ready';
    await db.model.collection.insertOne({
      _id,
      key: `lesson-videos/${_id.toString()}`,
      sizeBytes: 8 * PART,
      fingerprint: 'f',
      status,
      createdBy,
      ...(lessonId ? { lessonId } : {}),
      parts: Array.from({ length: isReady ? 8 : parts }, (_, n) => ({ n, etag: 'e' })),
      createdAt: (isReady
        ? completedAt.minus({ minutes: uploadMinutes })
        : NOW.minus({ days: 1 })
      ).toJSDate(),
      updatedAt: (isReady ? completedAt : NOW.minus({ minutes: idleMinutes })).toJSDate(),
      ...(isReady ? { completedAt: completedAt.toJSDate() } : {}),
      ...(r2Completed ? { r2CompletedAt: completedAt.toJSDate() } : {}),
    });
    return _id;
  }

  async function bound(startsAt: DateTime = NOW.minus({ days: 1 })) {
    const videoId = new Types.ObjectId();
    const lessonId = await lessonAt(startsAt, [videoId.toString()]);
    return { lessonId, videoId };
  }

  /** Готовое видео, уже стоящее в записях своего занятия. */
  async function readyInLesson(seed: VideoSeed = {}, startsAt?: DateTime) {
    const { lessonId } = await bound(startsAt);
    const id = await seedVideo(lessonId, { ...seed, status: 'ready' });
    await db.lessonModel.updateOne(
      { _id: lessonId },
      { $set: { 'recordings.0.videoId': id.toString() } },
    );
    return { id, lessonId };
  }

  async function stored(id: Types.ObjectId) {
    return db.model.findById(id).lean<StoredVideo | null>();
  }

  it('выборка готовых за сутки опирается на индекс { status, completedAt }', () => {
    const indexed = db.model.schema
      .indexes()
      .map(([fields]) => Object.keys(fields).join());

    expect(indexed).toContain('status,completedAt');
  });

  describe('запись загружена', () => {
    it('долгая загрузка, запись в занятии: одно сообщение, отметка в базе', async () => {
      const { id, lessonId } = await readyInLesson();

      const result = await service.announce(NOW);

      expect(result).toEqual({ notified: 1 });
      expect(notifyReady).toHaveBeenCalledWith(
        {
          userId: OWNER.toString(),
          lessonId: lessonId.toString(),
          label: 'Тайцзи, пн 14:00',
        },
        false,
      );
      expect((await stored(id))?.readyNoticeAt).toBeInstanceOf(Date);
    });

    it('второй тик ничего не шлёт', async () => {
      await readyInLesson();

      await service.announce(NOW);
      const second = await service.announce(NOW.plus({ minutes: 1 }));

      expect(second).toEqual({ notified: 0 });
      expect(notifyReady).toHaveBeenCalledTimes(1);
    });

    it('два тика одновременно (второй инстанс при деплое): сообщение одно', async () => {
      await readyInLesson();

      await Promise.all([service.announce(NOW), service.announce(NOW)]);

      expect(notifyReady).toHaveBeenCalledTimes(1);
    });

    it('отметка не двигает updatedAt: срок брошенной загрузки не продлевается', async () => {
      const { id } = await readyInLesson();
      const before = (await stored(id))?.updatedAt;

      await service.announce(NOW);

      expect((await stored(id))?.updatedAt).toEqual(before);
    });

    it('занятие впереди: ученики увидят после начала', async () => {
      await readyInLesson({}, NOW.plus({ days: 2 }));

      await service.announce(NOW);

      expect(notifyReady).toHaveBeenCalledWith(expect.anything(), true);
    });

    it('загрузка короче двух минут: учитель видел её на экране, молчим', async () => {
      const { id } = await readyInLesson({ uploadMinutes: 1 });

      await service.announce(NOW);

      expect(notifyReady).not.toHaveBeenCalled();
      expect((await stored(id))?.readyNoticeAt).toBeUndefined();
    });

    it('видео ещё не стоит в занятии: пока молчим и не помечаем', async () => {
      const lessonId = await lessonAt(NOW.minus({ days: 1 }));
      const id = await seedVideo(lessonId);

      await service.announce(NOW);

      expect(notifyReady).not.toHaveBeenCalled();
      expect((await stored(id))?.readyNoticeAt).toBeUndefined();
    });

    it('страховочная привязка поставила запись позже: следующий тик сообщает', async () => {
      const lessonId = await lessonAt(NOW.minus({ days: 1 }));
      const id = await seedVideo(lessonId);
      await service.announce(NOW);

      await db.lessonModel.updateOne(
        { _id: lessonId },
        { $push: { recordings: { title: 'Запись', videoId: id.toString() } } },
      );
      await service.announce(NOW.plus({ minutes: 1 }));

      expect(notifyReady).toHaveBeenCalledTimes(1);
    });

    it('занятие удалено: молчим', async () => {
      await seedVideo(new Types.ObjectId());

      await service.announce(NOW);

      expect(notifyReady).not.toHaveBeenCalled();
    });

    it('класс удалён: подписи нет, молчим', async () => {
      await readyInLesson();
      await db.classModel.deleteMany({});

      await service.announce(NOW);

      expect(notifyReady).not.toHaveBeenCalled();
    });

    it('старше окна повторов: уже не новость', async () => {
      await readyInLesson({ completedMinutesAgo: 25 * 60 });

      await service.announce(NOW);

      expect(notifyReady).not.toHaveBeenCalled();
    });

    it('загрузка старым путём, без занятия и владельца: молчим', async () => {
      await seedVideo(null);

      await service.announce(NOW);

      expect(notifyReady).not.toHaveBeenCalled();
    });
  });

  describe('загрузка остановилась', () => {
    it('30 минут без частей: одно сообщение с процентом, отметка в базе', async () => {
      const lessonId = await lessonAt(NOW.plus({ days: 1 }));
      const id = await seedVideo(lessonId, { status: 'uploading', parts: 5 });

      const result = await service.announce(NOW);

      expect(result).toEqual({ notified: 1 });
      expect(notifyStalled).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: OWNER.toString(),
          lessonId: lessonId.toString(),
        }),
        62,
      );
      const doc = await stored(id);
      expect(doc?.stalledNoticeAt).toBeInstanceOf(Date);
      expect(doc?.updatedAt).toEqual(NOW.minus({ minutes: 45 }).toJSDate());
    });

    it('второй тик и два тика сразу — по-прежнему одно сообщение', async () => {
      await seedVideo(await lessonAt(NOW), { status: 'uploading' });

      await Promise.all([service.announce(NOW), service.announce(NOW)]);
      await service.announce(NOW.plus({ minutes: 1 }));

      expect(notifyStalled).toHaveBeenCalledTimes(1);
    });

    it('часть пришла 10 минут назад: ещё идёт', async () => {
      await seedVideo(await lessonAt(NOW), { status: 'uploading', idleMinutes: 10 });

      await service.announce(NOW);

      expect(notifyStalled).not.toHaveBeenCalled();
    });

    it('стоит больше суток: уже не новость', async () => {
      await seedVideo(await lessonAt(NOW), { status: 'uploading', idleMinutes: 25 * 60 });

      await service.announce(NOW);

      expect(notifyStalled).not.toHaveBeenCalled();
    });

    it('R2 уже собрал файл: загрузка идёт к «готово», не «остановилась»', async () => {
      await seedVideo(await lessonAt(NOW), { status: 'uploading', r2Completed: true });

      await service.announce(NOW);

      expect(notifyStalled).not.toHaveBeenCalled();
    });

    it('занятие удалено или класс удалён: открывать нечего, молчим', async () => {
      await seedVideo(new Types.ObjectId(), { status: 'uploading' });
      await seedVideo(await lessonAt(NOW), { status: 'uploading' });
      await db.classModel.deleteMany({});

      await service.announce(NOW);

      expect(notifyStalled).not.toHaveBeenCalled();
    });
  });

  describe('сбои и получатели', () => {
    it('нет чата: не шлёт, не помечает, на тик спрашивает один раз на человека', async () => {
      hasChat.mockResolvedValue(false);
      const first = await readyInLesson();
      await readyInLesson();

      await service.announce(NOW);

      expect(hasChat).toHaveBeenCalledTimes(1);
      expect(notifyReady).not.toHaveBeenCalled();
      expect((await stored(first.id))?.readyNoticeAt).toBeUndefined();
    });

    it('учитель подключил бота позже: следующий тик сообщает', async () => {
      hasChat.mockResolvedValueOnce(false);
      await readyInLesson();

      await service.announce(NOW);
      await service.announce(NOW.plus({ minutes: 1 }));

      expect(notifyReady).toHaveBeenCalledTimes(1);
    });

    it('Telegram не доставил: отметка снята, следующий тик повторяет', async () => {
      notifyReady.mockResolvedValueOnce(false);
      const { id } = await readyInLesson();

      const first = await service.announce(NOW);
      expect(first).toEqual({ notified: 0 });
      expect((await stored(id))?.readyNoticeAt).toBeUndefined();

      const second = await service.announce(NOW.plus({ minutes: 1 }));
      expect(second).toEqual({ notified: 1 });
      expect((await stored(id))?.readyNoticeAt).toBeInstanceOf(Date);
    });

    it('отметку снять не удалось: громко в лог, тик не падает', async () => {
      notifyReady.mockResolvedValueOnce(false);
      const { id } = await readyInLesson();
      const realUpdate = db.model.updateOne.bind(db.model);
      jest
        .spyOn(db.model, 'updateOne')
        .mockImplementationOnce(realUpdate)
        .mockRejectedValueOnce(new Error('Mongo'));

      const result = await service.announce(NOW);

      expect(result).toEqual({ notified: 0 });
      expect(errorLog).toHaveBeenCalledWith(
        expect.stringContaining(id.toString()),
        expect.any(String),
      );
    });

    it('падение отправки одному учителю не теряет остальных и логируется', async () => {
      notifyReady.mockRejectedValueOnce(new Error('сеть'));
      const failed = await readyInLesson({ completedMinutesAgo: 5 });
      await readyInLesson({ completedMinutesAgo: 1 }).then(({ id }) =>
        db.model.updateOne({ _id: id }, { $set: { createdBy: OTHER_OWNER } }),
      );

      const result = await service.announce(NOW);

      expect(result).toEqual({ notified: 1 });
      expect(errorLog).toHaveBeenCalledWith(
        expect.stringContaining(failed.id.toString()),
        expect.any(String),
      );
      expect((await stored(failed.id))?.readyNoticeAt).toBeUndefined();
    });

    it('битый пояс у класса одной загрузки не глушит остальные и второй шаг', async () => {
      const broken = await readyInLesson({ completedMinutesAgo: 10 });
      const lesson = await db.lessonModel.findById(broken.lessonId).lean();
      await db.classModel.collection.updateOne(
        { _id: lesson?.classId },
        { $set: { tz: 'Нет/Такого' } },
      );
      const healthy = await readyInLesson({ completedMinutesAgo: 1 });
      const { lessonId } = await bound();
      const stalledId = await seedVideo(lessonId, { status: 'uploading' });

      const result = await service.announce(NOW);

      expect(result).toEqual({ notified: 2 });
      expect(errorLog).toHaveBeenCalledWith(
        expect.stringContaining(broken.id.toString()),
        expect.any(String),
      );
      expect((await stored(healthy.id))?.readyNoticeAt).toBeInstanceOf(Date);
      expect((await stored(stalledId))?.stalledNoticeAt).toBeInstanceOf(Date);
    });

    it('загрузки без чата не вытесняют из пачки загрузку учителя с ботом', async () => {
      hasChat.mockImplementation((userId: string) =>
        Promise.resolve(userId === OWNER.toString()),
      );
      const completedAt = NOW.minus({ hours: 10 }).toJSDate();
      const silent = Array.from({ length: LIST_LIMIT_MAX - 1 }, () => ({
        status: 'ready',
        createdBy: OTHER_OWNER,
        lessonId: new Types.ObjectId(),
        createdAt: NOW.minus({ hours: 11 }).toJSDate(),
        completedAt,
      }));
      await db.model.collection.insertMany(silent);
      const { id } = await readyInLesson({ completedMinutesAgo: 1 });

      const result = await service.announce(NOW);

      expect(result).toEqual({ notified: 1 });
      expect((await stored(id))?.readyNoticeAt).toBeInstanceOf(Date);
    });

    it('не удалось узнать про чат: логируем и идём дальше', async () => {
      hasChat.mockRejectedValueOnce(new Error('Mongo'));
      await readyInLesson();

      const result = await service.announce(NOW);

      expect(result).toEqual({ notified: 0 });
      expect(errorLog).toHaveBeenCalled();
    });
  });
});
