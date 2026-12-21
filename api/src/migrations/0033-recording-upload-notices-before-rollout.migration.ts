// Загрузки записей, существовавшие до шага «итог загрузки» бота (ADR-0210), помечаем
// как уже объявленные. Иначе первый же тик после выката разослал бы «Запись загружена»
// и «Загрузка остановилась» про всё за прошлые сутки: для учителя это выглядело бы как
// новость о событии, которого сейчас не было.
//
// Правила.
// (а) Готовые (`status: ready`) без `readyNoticeAt` — получают `readyNoticeAt`.
// (б) Незаконченные, у которых R2 ещё не собрал файл и последняя часть пришла не позже
//     получаса назад, — получают `stalledNoticeAt`. Идущие прямо сейчас не трогаем:
//     если встанут, учитель о них узнает.
// Идемпотентна: помеченное повторный прогон не выбирает. Expand → contract: старый код
// этих полей не читает.
import { DateTime } from 'luxon';
import type { mongo } from 'mongoose';

type Db = mongo.Db;

const VIDEOS = 'lesson_videos';
/** Как `STALLED_AFTER_MINUTES` в recording-upload-notice.queries.ts. */
const STALLED_AFTER_MINUTES = 30;

export const recordingUploadNoticesBeforeRollout = {
  id: '0033-recording-upload-notices-before-rollout',
  async up(db: Db): Promise<string[]> {
    const now = DateTime.utc();
    const videos = db.collection(VIDEOS);
    const ready = await videos.updateMany(
      { status: 'ready', readyNoticeAt: { $exists: false } },
      { $set: { readyNoticeAt: now.toJSDate() } },
    );
    const stalled = await videos.updateMany(
      {
        status: 'uploading',
        r2CompletedAt: { $exists: false },
        stalledNoticeAt: { $exists: false },
        updatedAt: { $lte: now.minus({ minutes: STALLED_AFTER_MINUTES }).toJSDate() },
      },
      { $set: { stalledNoticeAt: now.toJSDate() } },
    );
    return [
      `готовых загрузок помечено объявленными: ${ready.modifiedCount}`,
      `брошенных загрузок помечено объявленными: ${stalled.modifiedCount}`,
    ];
  },
};
