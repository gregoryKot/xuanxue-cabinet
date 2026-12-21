// Что написать над плеером на странице записи без входа (ADR-0204). Чистая
// функция: пояс зрителя берётся из браузера (lib/formatDate.ts), в тестах его
// задаёт аргумент.
import type { PublicRecordingDto } from '@xuanxue/shared';
import { formatDateTime } from '../lib/formatDate';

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

export function describeRecording(
  recording: PublicRecordingDto,
  timeZone?: string,
): RecordingCaption {
  return {
    heading: recording.className,
    topic: nonEmpty(recording.topic),
    when: formatDateTime(recording.startsAt, timeZone),
    recordingTitle: nonEmpty(recording.title),
  };
}
