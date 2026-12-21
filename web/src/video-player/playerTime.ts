// Время в плеере: длительность словами («58 минут») для кадра до запуска и
// «23:10» для шкалы. Склонение — общий pluralRu (shared/src/plural-ru.ts).
import { pluralRu } from '@xuanxue/shared';

const SECONDS_IN_MINUTE = 60;
const MINUTES_IN_HOUR = 60;
const SECONDS_IN_HOUR = SECONDS_IN_MINUTE * MINUTES_IN_HOUR;

const LESS_THAN_MINUTE = 'меньше минуты';
const MINUTE_FORMS = { one: 'минута', few: 'минуты', many: 'минут', other: 'минуты' };
const HOUR_FORMS = { one: 'час', few: 'часа', many: 'часов', other: 'часа' };

function isUsable(seconds: number): boolean {
  return Number.isFinite(seconds) && seconds >= 0;
}

/** «58 минут», «1 час 12 минут», «2 часа», «меньше минуты». Минуты округляются:
 * «59 минут 40 секунд» человек читает как «час». Неизвестная длительность
 * (NaN, минус) — `null`: подписи нет, а не «0 минут». */
export function formatDurationWords(seconds: number): string | null {
  if (!isUsable(seconds)) return null;
  if (seconds < SECONDS_IN_MINUTE) return LESS_THAN_MINUTE;
  const totalMinutes = Math.round(seconds / SECONDS_IN_MINUTE);
  const hours = Math.floor(totalMinutes / MINUTES_IN_HOUR);
  const minutes = totalMinutes % MINUTES_IN_HOUR;
  const hoursText = hours > 0 ? `${hours} ${pluralRu(hours, HOUR_FORMS)}` : '';
  const minutesText = minutes > 0 ? `${minutes} ${pluralRu(minutes, MINUTE_FORMS)}` : '';
  return [hoursText, minutesText].filter(Boolean).join(' ');
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** «23:10» и «1:02:07»: секунды отбрасываются вниз, как у системных плееров. */
export function formatClock(seconds: number): string {
  const whole = isUsable(seconds) ? Math.floor(seconds) : 0;
  const hours = Math.floor(whole / SECONDS_IN_HOUR);
  const minutes = Math.floor((whole % SECONDS_IN_HOUR) / SECONDS_IN_MINUTE);
  const rest = whole % SECONDS_IN_MINUTE;
  if (hours === 0) return `${minutes}:${pad2(rest)}`;
  return `${hours}:${pad2(minutes)}:${pad2(rest)}`;
}
