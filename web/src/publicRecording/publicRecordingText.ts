// Что написать над плеером на странице записи без входа (ADR-0204). Чистая
// функция: пояс зрителя берётся из браузера (lib/formatDate.ts), в тестах его
// задаёт аргумент.
import type { PublicRecordingDto } from '@xuanxue/shared';
import { dateKey, formatDayHeading, formatTime } from '../lib/formatDate';

/** Название вкладки, пока запись грузится или не открылась: название занятия
 * ещё неизвестно, а токен в заголовок вкладки не кладём (он секрет). */
export const FALLBACK_PAGE_TITLE = 'Запись занятия';

export interface RecordingCaption {
  /** Название занятия — заголовок страницы и вкладки. */
  heading: string;
  /** Тема занятия, если учитель её задал. */
  topic: string | null;
  /** «Вс, 7 сентября, 19:00» в поясе зрителя. */
  when: string;
  /** Название записи, если оно есть: у занятия их может быть несколько. */
  recordingTitle: string | null;
}

function nonEmpty(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

const YEAR_LENGTH = 4;

/** «Вс, 8 ноября, 19:00»; год дописывается, только когда занятие не в этом году:
 * ссылку открывают и через год, и без года «8 ноября» читается как ближайшее.
 * `now` — явный аргумент, не часы внутри (CLAUDE.md «Детерминизм»). */
function formatWhen(iso: string, now: string, timeZone?: string): string {
  const year = dateKey(iso, timeZone).slice(0, YEAR_LENGTH);
  const isOtherYear = year !== dateKey(now, timeZone).slice(0, YEAR_LENGTH);
  const day = formatDayHeading(iso, timeZone);
  return `${day}${isOtherYear ? ` ${year}` : ''}, ${formatTime(iso, timeZone)}`;
}

export function describeRecording(
  recording: PublicRecordingDto,
  now: string,
  timeZone?: string,
): RecordingCaption {
  return {
    heading: recording.className,
    topic: nonEmpty(recording.topic),
    when: formatWhen(recording.startsAt, now, timeZone),
    recordingTitle: nonEmpty(recording.title),
  };
}
