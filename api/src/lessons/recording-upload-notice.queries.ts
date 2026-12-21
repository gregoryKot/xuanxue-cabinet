// Выборки шага «итог загрузки записи» (RecordingUploadNoticeService, ADR-0210). Оба
// вида ограничены окном повторов (`LESSON_NOTICE_WINDOW_HOURS`): то, что не удалось
// сказать за сутки, уже не новость, и тик не перебирает такие документы вечно.
import { Duration, type DateTime } from 'luxon';
import type { Model, Types } from 'mongoose';
import { LIST_LIMIT_MAX } from '@xuanxue/shared';
import type { LessonVideoRecord } from '../lesson-videos/lesson-video.schema';
import { noticeWindowStart } from './lesson-notice-queries';

/** Загрузка короче этого учитель и так видел на экране — отдельно не сообщаем. */
const LONG_UPLOAD_MINUTES = 2;
/** Без новых частей столько — загрузка «остановилась». */
const STALLED_AFTER_MINUTES = 30;
// Пачка не «20»: документы, которым сообщение не положено (у учителя нет бота или вид
// выключен, занятие удалено, запись не встала в занятие), отметки не получают и остаются
// в выборке до конца окна. Пачка в 20 застревала бы на них и не доходила до загрузок
// других учителей (та же ловушка, что в lesson-notice-queries.ts).
const NOTICE_BATCH_LIMIT = LIST_LIMIT_MAX;

export interface UploadNoticeVideo {
  _id: Types.ObjectId;
  lessonId: Types.ObjectId;
  createdBy: Types.ObjectId;
  sizeBytes: number;
  parts: { n: number }[];
}

const PROJECTION = { lessonId: 1, createdBy: 1, sizeBytes: 1, 'parts.n': 1 };
const HAS_OWNER_AND_LESSON = {
  lessonId: { $exists: true },
  createdBy: { $exists: true },
};
const LONG_UPLOAD_MS = Duration.fromObject({ minutes: LONG_UPLOAD_MINUTES }).as(
  'milliseconds',
);

/** Готовые за окно, о которых ещё не сообщали и которые грузились дольше
 * `LONG_UPLOAD_MINUTES` (разность дат считает сама Mongo). Встали ли они в занятие,
 * решает вызывающий: страховочная привязка (ADR-0209) может поставить запись позже. */
export function findReadyUploads(
  model: Model<LessonVideoRecord>,
  now: DateTime,
): Promise<UploadNoticeVideo[]> {
  return model
    .find(
      {
        status: 'ready',
        ...HAS_OWNER_AND_LESSON,
        readyNoticeAt: { $exists: false },
        completedAt: { $gte: noticeWindowStart(now), $lte: now.toJSDate() },
        $expr: { $gt: [{ $subtract: ['$completedAt', '$createdAt'] }, LONG_UPLOAD_MS] },
      },
      PROJECTION,
    )
    .sort({ completedAt: 1 })
    .limit(NOTICE_BATCH_LIMIT)
    .lean<UploadNoticeVideo[]>();
}

/** Незаконченные загрузки с занятием, у которых последняя часть пришла не позже
 * `STALLED_AFTER_MINUTES` назад, но и не раньше окна повторов. Загрузка, у которой R2
 * уже собрал файл, не в счёт: она сама идёт к «готово». */
export function findStalledUploads(
  model: Model<LessonVideoRecord>,
  now: DateTime,
): Promise<UploadNoticeVideo[]> {
  return model
    .find(
      {
        status: 'uploading',
        r2CompletedAt: { $exists: false },
        ...HAS_OWNER_AND_LESSON,
        stalledNoticeAt: { $exists: false },
        updatedAt: {
          $gte: noticeWindowStart(now),
          $lte: now.minus({ minutes: STALLED_AFTER_MINUTES }).toJSDate(),
        },
      },
      PROJECTION,
    )
    .sort({ updatedAt: 1 })
    .limit(NOTICE_BATCH_LIMIT)
    .lean<UploadNoticeVideo[]>();
}
