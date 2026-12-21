// Текст и числа полосы загрузки видео (ADR-0165): проценты по байтам, оценка
// «осталось около N минут» и редкие объявления для скринридера. Чистые функции
// без DOM, свой юнит-тест. Оценку времени считает uploadEta.ts.
import { formatEtaPhrase } from './uploadEta';

// До ответа сервера на `complete` честно — 99 %: все байты уже ушли, но файл ещё
// собирается и проверяется, а «100 %» с висящей полосой читалось бы как зависание.
const MAX_PERCENT_BEFORE_DONE = 99;
const PERCENT_SCALE = 100;
// Скринридер объявляет не каждый процент, а четверти: на каждый он бы читал без
// остановки и заглушал всё остальное на экране.
const ANNOUNCE_STEPS = [75, 50, 25] as const;
// Неразрывный пробел: «42 %» не переносится на две строки.
export const PERCENT_SIGN = ' %';

const ASSEMBLING_TEXT = 'Собираем файл…';

export interface UploadBytes {
  /** Байты частей, которые сервер уже принял. */
  confirmedBytes: number;
  /** Байты части, которая уходит прямо сейчас (от 0 до размера части). */
  inFlightBytes: number;
  totalBytes: number;
}

/** Сколько байт показывать: «в полёте» не может превысить остаток файла, а при
 * повторе части возвращается к принятому — ниже принятого не падает никогда. */
function shownBytes({ confirmedBytes, inFlightBytes, totalBytes }: UploadBytes): number {
  const confirmed = Math.min(Math.max(confirmedBytes, 0), totalBytes);
  return confirmed + Math.min(Math.max(inFlightBytes, 0), totalBytes - confirmed);
}

/** Целый процент, не выше 99 до ответа `complete`. Целочисленное деление:
 * 580 / 1000 * 100 в числах с плавающей точкой даёт 57.999…, и процент терялся. */
export function uploadPercent(bytes: UploadBytes): number {
  if (bytes.totalBytes <= 0) return 0;
  const percent = Math.floor((shownBytes(bytes) * PERCENT_SCALE) / bytes.totalBytes);
  return Math.min(percent, MAX_PERCENT_BEFORE_DONE);
}

/** Все байты уже приняты, ждём ответ `complete`. */
export function isAssemblingFile({ confirmedBytes, totalBytes }: UploadBytes): boolean {
  return totalBytes > 0 && confirmedBytes >= totalBytes;
}

/** Строка под полосой: с `**` для RichText (VOICE.md «Акценты»). */
export function uploadProgressText(
  bytes: UploadBytes,
  etaSeconds: number | null,
): string {
  if (isAssemblingFile(bytes)) return ASSEMBLING_TEXT;
  const percentText = `**${uploadPercent(bytes)}${PERCENT_SIGN}**`;
  const eta = formatEtaPhrase(etaSeconds);
  if (!eta) return percentText;
  return `${percentText} · осталось ${eta.isApproximate ? 'около ' : ''}**${eta.text}**`;
}

/** Та же строка без `**` — для `aria-valuetext`. */
export function plainProgressText(text: string): string {
  return text.replaceAll('**', '');
}

/** Объявление для скринридера: меняется только на 25, 50 и 75 %, между ними
 * текст тот же, и `aria-live` молчит. Пустая строка — объявлять нечего. */
export function progressAnnouncement(percent: number): string {
  const step = ANNOUNCE_STEPS.find((threshold) => percent >= threshold);
  return step === undefined ? '' : `Загружено ${step}${PERCENT_SIGN}`;
}
