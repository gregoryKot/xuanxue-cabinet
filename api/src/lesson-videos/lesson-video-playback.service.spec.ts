// Счётчики воспроизведения записей (ADR-0206) против настоящей Mongo: событие
// записывается на самой записи, право смотреть то же, что у просмотра, сбой счётчика
// просмотр не ломает. Read-after-write: пишем событием — читаем из базы.
import { Logger } from '@nestjs/common';
import { LESSON_VIDEO_NOT_FOUND_MESSAGE } from '@xuanxue/shared';
import { InvalidInputError, NotFoundError } from '../common/errors';
import type { UserLean } from '../users/users.service';
import { LessonVideoPlaybackService } from './lesson-video-playback.service';
import { sumPlayback } from './lesson-video-playback.queries';
import {
  createVideoAt,
  openLessonVideoDb,
  type LessonVideoDb,
  type PlaybackCounters,
} from './lesson-video.test-support';
import { LessonVideoShareService } from './lesson-video-share.service';

const STAFF = { roles: ['teacher'] } as unknown as UserLean;
const STUDENT = { roles: [] } as unknown as UserLean;
const STARTED = { kind: 'started', firstFrameMs: 1500 } as const;
// Граница из shared/src/video-playback.ts — две минуты.
const MAX_FIRST_FRAME_MS = 120_000;
const MISSING_ID = '507f1f77bcf86cd799439011';

describe('LessonVideoPlaybackService', () => {
  let db: LessonVideoDb;
  let service: LessonVideoPlaybackService;
  let share: LessonVideoShareService;

  beforeAll(async () => {
    db = await openLessonVideoDb();
    service = new LessonVideoPlaybackService(db.model, db.lessonModel);
    share = new LessonVideoShareService(db.model, db.lessonModel, db.broadcastModel);
  }, 60_000);

  afterAll(async () => {
    await db.memory.stop();
  });

  afterEach(async () => {
    await db.clear();
    jest.restoreAllMocks();
  });

  async function counters(id: string) {
    const doc = await db.model
      .findById(id, 'plays playFailures firstFrameMsTotal firstFrameSamples')
      .lean();
    return {
      plays: doc?.plays,
      playFailures: doc?.playFailures,
      firstFrameMsTotal: doc?.firstFrameMsTotal,
      firstFrameSamples: doc?.firstFrameSamples,
    };
  }

  it('запуски копятся: число, сумма и количество замеров; сбои — отдельно', async () => {
    const id = await db.createVideo();
    await service.recordForUser(id, STAFF, STARTED);
    await service.recordForUser(id, STAFF, { kind: 'started', firstFrameMs: 500 });
    await service.recordForUser(id, STAFF, { kind: 'failed' });

    expect(await counters(id)).toEqual({
      plays: 2,
      playFailures: 1,
      firstFrameMsTotal: 2000,
      firstFrameSamples: 2,
    });
  });

  it('время сверх границы обрезается', async () => {
    const id = await db.createVideo();

    await service.recordForUser(id, STAFF, { kind: 'started', firstFrameMs: 10_000_000 });

    expect((await counters(id)).firstFrameMsTotal).toBe(MAX_FIRST_FRAME_MS);
  });

  it('ученик: видео в записи занятия — считается; не привязанное — 404 и счётчик не тронут', async () => {
    const attached = await db.createVideo();
    await db.attach(attached);
    const loose = await db.createVideo();

    await service.recordForUser(attached, STUDENT, STARTED);
    const refusal = await service
      .recordForUser(loose, STUDENT, STARTED)
      .catch((e: unknown) => e);

    expect((await counters(attached)).plays).toBe(1);
    expect(refusal).toBeInstanceOf(NotFoundError);
    expect((refusal as NotFoundError).message).toBe(LESSON_VIDEO_NOT_FOUND_MESSAGE);
    expect((await counters(loose)).plays).toBeUndefined();
  });

  it('несуществующее и недогруженное видео — 404', async () => {
    const uploading = await db.createVideo('uploading');

    await expect(service.recordForUser(MISSING_ID, STAFF, STARTED)).rejects.toThrow(
      NotFoundError,
    );
    await expect(service.recordForUser(uploading, STAFF, STARTED)).rejects.toThrow(
      NotFoundError,
    );
  });

  it('по ссылке: открытая считает, закрытая — 404 без записи в базу', async () => {
    const id = await db.createVideo();
    const lessonId = await db.attach(id);
    const { token } = await share.open(id, lessonId.toString());

    await service.recordForToken(token, STARTED);
    await share.close(id);
    await expect(service.recordForToken(token, STARTED)).rejects.toThrow(NotFoundError);

    expect((await counters(id)).plays).toBe(1);
  });

  it('«запись пошла» без времени вызовом мимо HTTP — ошибка ввода, а не нулевой замер', async () => {
    const id = await db.createVideo();

    await expect(service.recordForUser(id, STAFF, { kind: 'started' })).rejects.toThrow(
      InvalidInputError,
    );
    expect((await counters(id)).plays).toBeUndefined();
  });

  it('сбой самого счётчика просмотр не ломает: ответа с ошибкой нет, в лог — есть', async () => {
    const id = await db.createVideo();
    const logError = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    jest.spyOn(db.model, 'updateOne').mockReturnValue({
      exec: () => Promise.reject(new Error('mongo упала')),
    } as unknown as ReturnType<typeof db.model.updateOne>);

    await expect(service.recordForUser(id, STAFF, STARTED)).resolves.toBeUndefined();

    expect(logError).toHaveBeenCalledWith(expect.stringContaining(id));
  });
});

describe('sumPlayback', () => {
  let db: LessonVideoDb;
  const NOW = new Date('2026-10-10T12:00:00Z');
  const DAY_MS = 86_400_000;

  beforeAll(async () => {
    db = await openLessonVideoDb();
  }, 60_000);

  afterAll(async () => {
    await db.memory.stop();
  });

  afterEach(async () => {
    await db.clear();
  });

  function create(daysAgo: number, counters: PlaybackCounters): Promise<void> {
    return createVideoAt(db.model, new Date(NOW.getTime() - daysAgo * DAY_MS), counters);
  }

  it('пустая база — нули, не undefined и не NaN', async () => {
    expect(await sumPlayback(db.model, new Date(NOW.getTime() - 30 * DAY_MS))).toEqual({
      plays: 0,
      playFailures: 0,
      firstFrameMsTotal: 0,
      firstFrameSamples: 0,
    });
  });

  it('суммирует записи окна; старше окна и без счётчиков — не мешают', async () => {
    await create(5, {
      plays: 3,
      playFailures: 1,
      firstFrameMsTotal: 6000,
      firstFrameSamples: 3,
    });
    await create(10, { plays: 2, firstFrameMsTotal: 1000, firstFrameSamples: 2 });
    await create(20, {});
    await create(45, { plays: 99, playFailures: 99 });

    expect(await sumPlayback(db.model, new Date(NOW.getTime() - 30 * DAY_MS))).toEqual({
      plays: 5,
      playFailures: 1,
      firstFrameMsTotal: 7000,
      firstFrameSamples: 5,
    });
  });
});
