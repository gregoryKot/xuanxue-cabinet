// Страховочная привязка записи к занятию (ADR-0209) против настоящей Mongo. Сам
// `addRecording` — замена с теми же условиями идемпотентности ($nor по url/videoId), что
// у настоящего (lessons.recording.ts); полный путь с настоящим сервисом и гонкой с
// `complete` — api/test/recording-uploads-pending.e2e-spec.ts.
import { Logger } from '@nestjs/common';
import { DateTime } from 'luxon';
import { Types } from 'mongoose';
import type { AddRecordingInput } from '@xuanxue/shared';
import {
  openLessonVideoDb,
  type LessonVideoDb,
} from '../lesson-videos/lesson-video.test-support';
import { buildRecordingDuplicateConditions } from './lessons.recording';
import type { LessonsService } from './lessons.service';
import { RecordingBindSweepService } from './recording-bind-sweep.service';

const NOW = DateTime.utc(2026, 12, 21, 12, 0, 0);
const READY_LONG_AGO = NOW.minus({ minutes: 11 });
const TAKEN_URL = 'https://cloud.example/taken';

describe('RecordingBindSweepService', () => {
  let db: LessonVideoDb;
  let service: RecordingBindSweepService;
  let addRecording: jest.Mock;
  let errorLog: jest.SpyInstance;

  beforeAll(async () => {
    db = await openLessonVideoDb();
    addRecording = jest.fn(async (id: string, input: AddRecordingInput) => {
      await db.lessonModel.updateOne(
        { _id: id, $nor: buildRecordingDuplicateConditions(input) },
        {
          $push: {
            recordings: { title: input.title, url: input.url, videoId: input.videoId },
          },
        },
      );
      const lesson = await db.lessonModel.findById(id).lean();
      return { recordings: lesson?.recordings ?? [] };
    });
    service = new RecordingBindSweepService(db.model, db.lessonModel, {
      addRecording,
    } as unknown as LessonsService);
  }, 60_000);

  afterAll(async () => {
    await db.memory.stop();
  });

  beforeEach(() => {
    addRecording.mockClear();
    errorLog = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await db.clear();
  });

  async function lessonWith(
    recordings: { title: string; url?: string; videoId?: string }[] = [],
  ): Promise<Types.ObjectId> {
    const cls = await db.classModel.create({ title: 'Тайцзи', format: 'online' });
    const lesson = await db.lessonModel.create({
      classId: cls._id,
      startsAt: NOW.minus({ days: 1 }).toJSDate(),
      durationMin: 60,
      recordings,
    });
    return lesson._id;
  }

  async function readyVideo(
    lessonId: Types.ObjectId | undefined,
    extra: {
      completedAt?: DateTime;
      title?: string;
      url?: string;
      holdPost?: boolean;
      status?: 'ready' | 'uploading';
    } = {},
  ): Promise<string> {
    const {
      completedAt = READY_LONG_AGO,
      status = 'ready',
      title,
      url,
      holdPost,
    } = extra;
    const doc = await db.model.create({
      key: `lesson-videos/${new Types.ObjectId().toString()}`,
      sizeBytes: 1,
      fingerprint: 'f',
      status,
      contentType: 'video/mp4',
      completedAt: completedAt.toJSDate(),
      ...(lessonId ? { lessonId } : {}),
      ...(title ? { title } : {}),
      ...(url ? { url } : {}),
      ...(holdPost ? { holdPost } : {}),
    });
    return doc._id.toString();
  }

  async function recordingsOf(lessonId: Types.ObjectId) {
    const lesson = await db.lessonModel.findById(lessonId).lean();
    return lesson?.recordings ?? [];
  }

  it('готовый файл без записи в занятии — привязывается с названием и ссылкой', async () => {
    const lessonId = await lessonWith();
    const videoId = await readyVideo(lessonId, {
      title: 'Разбор',
      url: 'https://a.example/r',
    });

    await expect(service.bindReady(NOW)).resolves.toEqual({ bound: 1, detached: 0 });

    expect(await recordingsOf(lessonId)).toEqual([
      expect.objectContaining({ title: 'Разбор', url: 'https://a.example/r', videoId }),
    ]);
  });

  it('ссылка была вписана с ошибкой — привязка без поста в каналы', async () => {
    const lessonId = await lessonWith();
    const videoId = await readyVideo(lessonId, { title: 'Файл', holdPost: true });

    await service.bindReady(NOW);

    expect(addRecording).toHaveBeenCalledWith(
      lessonId.toString(),
      { videoId, title: 'Файл', url: undefined },
      NOW,
      { autoPost: false },
    );
  });

  it('повторный тик ничего не добавляет: запись одна, второго addRecording нет', async () => {
    const lessonId = await lessonWith();
    await readyVideo(lessonId);

    await service.bindReady(NOW);
    addRecording.mockClear();
    await expect(service.bindReady(NOW)).resolves.toEqual({ bound: 0, detached: 0 });

    expect(addRecording).not.toHaveBeenCalled();
    expect(await recordingsOf(lessonId)).toHaveLength(1);
  });

  it('уже стоящая запись (complete успел) не дублируется, чужие записи не мешают', async () => {
    const videoId = new Types.ObjectId().toString();
    const lessonId = await lessonWith([
      { title: 'Ссылка', url: 'https://cloud.example/a' },
      { title: 'Файл', videoId },
    ]);
    await db.model.create({
      _id: videoId,
      key: 'lesson-videos/x',
      sizeBytes: 1,
      fingerprint: 'f',
      status: 'ready',
      contentType: 'video/mp4',
      completedAt: READY_LONG_AGO.toJSDate(),
      lessonId,
    });

    await expect(service.bindReady(NOW)).resolves.toEqual({ bound: 0, detached: 0 });
    expect(await recordingsOf(lessonId)).toHaveLength(2);
  });

  it('не трогает: свежее (идёт complete), старше суток, не готовое, без занятия', async () => {
    const lessonId = await lessonWith();
    await readyVideo(lessonId, { completedAt: NOW.minus({ minutes: 9 }) });
    await readyVideo(lessonId, { completedAt: NOW.minus({ hours: 25 }) });
    await readyVideo(lessonId, { status: 'uploading' });
    await readyVideo(undefined);

    await expect(service.bindReady(NOW)).resolves.toEqual({ bound: 0, detached: 0 });
    expect(await recordingsOf(lessonId)).toHaveLength(0);
  });

  it('занятия нет — у видео снимается lessonId, файл остаётся уборщику сирот', async () => {
    const videoId = await readyVideo(new Types.ObjectId());

    await expect(service.bindReady(NOW)).resolves.toEqual({ bound: 0, detached: 1 });

    const video = await db.model.findById(videoId).lean();
    expect(video?.lessonId).toBeUndefined();
    expect(video?.status).toBe('ready');
    await expect(service.bindReady(NOW)).resolves.toEqual({ bound: 0, detached: 0 });
  });

  it('ссылка занята другой записью — привязка без ссылки, повтора на каждом тике нет', async () => {
    const lessonId = await lessonWith([{ title: 'Облако', url: TAKEN_URL }]);
    const videoId = await readyVideo(lessonId, { title: 'Файл', url: TAKEN_URL });

    await expect(service.bindReady(NOW)).resolves.toEqual({ bound: 1, detached: 0 });

    const recordings = await recordingsOf(lessonId);
    expect(recordings.filter((r) => r.videoId === videoId)).toEqual([
      expect.objectContaining({ title: 'Файл', videoId }),
    ]);
    expect(recordings.find((r) => r.videoId === videoId)?.url).toBeUndefined();
    // Ссылку уже разослали, второй пост о той же записи не нужен (ADR-0212).
    expect(addRecording).toHaveBeenLastCalledWith(
      lessonId.toString(),
      { videoId, title: 'Файл' },
      NOW,
      { autoPost: false },
    );
    await expect(service.bindReady(NOW)).resolves.toEqual({ bound: 0, detached: 0 });
  });

  it('сбой на одном видео логируется со стеком, остальные привязываются', async () => {
    const lessonId = await lessonWith();
    const broken = await readyVideo(lessonId, {
      completedAt: NOW.minus({ minutes: 30 }),
    });
    const fine = await readyVideo(lessonId);
    addRecording.mockRejectedValueOnce(new Error('mongo моргнул'));

    await expect(service.bindReady(NOW)).resolves.toEqual({ bound: 1, detached: 0 });

    expect(errorLog).toHaveBeenCalledTimes(1);
    expect(errorLog).toHaveBeenCalledWith(
      expect.stringContaining(broken),
      expect.stringContaining('mongo моргнул'),
    );
    expect((await recordingsOf(lessonId)).map((r) => r.videoId)).toEqual([fine]);
  });

  it('за тик берётся не больше пачки: остальное доберёт следующий тик', async () => {
    const lessonId = await lessonWith();
    const total = 51;
    await db.model.insertMany(
      Array.from({ length: total }, () => ({
        key: `lesson-videos/${new Types.ObjectId().toString()}`,
        sizeBytes: 1,
        fingerprint: 'f',
        status: 'ready',
        contentType: 'video/mp4',
        completedAt: READY_LONG_AGO.toJSDate(),
        lessonId,
      })),
    );

    await expect(service.bindReady(NOW)).resolves.toEqual({ bound: 50, detached: 0 });
    await expect(service.bindReady(NOW)).resolves.toEqual({ bound: 1, detached: 0 });
  });
});
