// Время в статистике экзамена (ADR-0202): медианы интервалов и месяц сдачи.
// Только Luxon (CLAUDE.md «Время»): `diff` считает по календарю, а не по
// «миллисекундам на глаз», и месяц берётся в поясе школы, не в UTC — работа,
// сданная 31 октября в 22:30 UTC, у школы уже ноябрьская.
import { DateTime } from 'luxon';
import { SCHOOL_TZ } from '@xuanxue/shared';
import { monthKeyOf } from '../payments/payment-month';

const HOURS_ROUNDING_STEP = 10; // до 0.1 часа

/** Интервал в единицах `unit`; кривые данные (конец раньше начала) — null,
 * а не отрицательное время в медиане. */
export function intervalOrNull(
  from: Date,
  to: Date,
  unit: 'minutes' | 'hours',
): number | null {
  const value = DateTime.fromJSDate(to).diff(DateTime.fromJSDate(from), unit)[unit];
  return value >= 0 ? value : null;
}

/** Медиана; чётное число значений — среднее двух средних. Пустой список —
 * undefined: «нет данных» не равно «0» (docs/adr/0025). */
export function medianOf(values: readonly number[]): number | undefined {
  if (values.length === 0) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  // Середина — одно значение при нечётной длине, два — при чётной.
  const middle = sorted.slice(sorted.length % 2 === 0 ? mid - 1 : mid, mid + 1);
  return middle.reduce((sum, value) => sum + value, 0) / middle.length;
}

export function roundMinutes(value: number | undefined): number | undefined {
  return value === undefined ? undefined : Math.round(value);
}

export function roundHours(value: number | undefined): number | undefined {
  return value === undefined
    ? undefined
    : Math.round(value * HOURS_ROUNDING_STEP) / HOURS_ROUNDING_STEP;
}

/** `YYYY-MM` момента сдачи в поясе школы (ADR-0049, тот же ключ, что у оплат). */
export function submittedMonthKey(submittedAt: Date): string {
  return monthKeyOf(DateTime.fromJSDate(submittedAt), SCHOOL_TZ);
}
