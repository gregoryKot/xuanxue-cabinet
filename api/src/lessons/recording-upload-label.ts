// Подпись занятия в сообщении бота о загрузке записи (ADR-0210): «Тайцзи, вт 19:00».
// День и время — в поясе класса: занятие «во вторник в 19:00 по Израилю» остаётся
// «вт 19:00» через переход времени, хотя в UTC его час сдвигается.
import { DateTime } from 'luxon';
import {
  ANSWER_VIDEO_LIMITS,
  WEEKDAY_LABELS_RU,
  classDisplayName,
  type Weekday,
} from '@xuanxue/shared';

const DAYS_IN_WEEK = 7;
const PERCENT_SCALE = 100;
// Как на экране занятия (web uploadProgressText): пока сервер не собрал файл, «100 %» не
// пишем — иначе бот и карточка в кабинете показали бы про одну загрузку разные числа.
const MAX_PERCENT_BEFORE_DONE = 99;

export interface LabelClass {
  title: string;
  groupLabel?: string;
  tz: string;
}

export function recordingUploadLabel(cls: LabelClass, startsAt: Date): string {
  const local = DateTime.fromJSDate(startsAt, { zone: 'utc' }).setZone(cls.tz);
  // Luxon: 1 = понедельник … 7 = воскресенье; в WEEKDAYS воскресенье — 0.
  const weekday = WEEKDAY_LABELS_RU[(local.weekday % DAYS_IN_WEEK) as Weekday];
  return `${classDisplayName(cls)}, ${weekday.toLowerCase()} ${local.toFormat('HH:mm')}`;
}

/** Сколько процентов файла уже принято: по байтам принятых частей, как на экране
 * занятия; целое, вниз: «62 %», а не «62,5 %», и не выше 99 до сборки файла. */
export function uploadPercent(receivedParts: number, sizeBytes: number): number {
  if (sizeBytes <= 0) return 0;
  const receivedBytes = Math.min(
    receivedParts * ANSWER_VIDEO_LIMITS.partBytes,
    sizeBytes,
  );
  const percent = Math.floor((receivedBytes * PERCENT_SCALE) / sizeBytes);
  return Math.min(percent, MAX_PERCENT_BEFORE_DONE);
}
