// Математика шкалы перемотки (ADR-0208): позиция пальца ↔ время, шаги
// клавиатуры. Чистые функции без DOM, чтобы границы проверялись тестом, а не
// на телефоне. Шаги — по образцу ползунка из WAI-ARIA APG.
import { clampSeek } from './usePlayerActions';

export const KEY_STEP_SECONDS = 5;
export const PAGE_STEP_SECONDS = 60;

/** Длительность известна и положительна: до метаданных шкала не двигается. */
export function isSeekable(duration: number): boolean {
  return Number.isFinite(duration) && duration > 0;
}

/** Доля записи 0…1 для ширины слоя и места бегунка. */
export function fractionOf(time: number, duration: number): number {
  if (!isSeekable(duration)) return 0;
  return Math.min(Math.max(time / duration, 0), 1);
}

interface TrackRect {
  left: number;
  width: number;
}

/** Время под пальцем; за краями дорожки палец не выводит время за запись. */
export function timeFromPointer(
  clientX: number,
  rect: TrackRect,
  duration: number,
): number {
  if (!isSeekable(duration) || rect.width <= 0) return 0;
  return clampSeek(((clientX - rect.left) / rect.width) * duration, duration);
}

const STEPS: Record<string, number> = {
  ArrowRight: KEY_STEP_SECONDS,
  ArrowUp: KEY_STEP_SECONDS,
  ArrowLeft: -KEY_STEP_SECONDS,
  ArrowDown: -KEY_STEP_SECONDS,
  PageUp: PAGE_STEP_SECONDS,
  PageDown: -PAGE_STEP_SECONDS,
};

/** Новое время по клавише или `null`, если клавиша шкале не нужна (тогда
 * событие не гасим: Tab и остальное работают как обычно). */
export function timeForKey(
  key: string,
  current: number,
  duration: number,
): number | null {
  if (!isSeekable(duration)) return null;
  if (key === 'Home') return 0;
  if (key === 'End') return duration;
  const step = STEPS[key];
  return step === undefined ? null : clampSeek(current + step, duration);
}
