// Оценка «осталось около N минут» для загрузки видео (ADR-0165): скорость
// считается по скользящему окну отметок «момент, сколько байт отдано в сеть», а
// не по всей загрузке — связь с телефона меняется, и среднее с самого начала
// врёт. Чистая логика без DOM и таймеров: момент приходит параметром `nowMs`
// (CLAUDE.md «Детерминизм»), снаружи его берёт beginVideoUpload.ts.
import { pluralRu, type PluralForms } from '@xuanxue/shared';

// Первые секунды скорость скачет (буфер сокета забирает первые мегабайты разом):
// число «осталось…» в это время не показываем.
const MIN_SPAN_MS = 5_000;
// Окно, по которому считается скорость: достаточно, чтобы сгладить рывки, и
// достаточно коротко, чтобы заметить, что связь стала лучше или хуже.
const WINDOW_MS = 20_000;
// Событий прогресса при живой отправке — несколько в секунду. Молчание дольше
// этого — пауза, обрыв сети или повтор части: окно начинается заново, иначе
// простой «съел» бы скорость и оценка ушла в часы.
const GAP_MS = 10_000;

interface Sample {
  atMs: number;
  bytes: number;
}

export class UploadEtaEstimator {
  private samples: Sample[] = [];

  /** Отметка «к моменту `nowMs` в сеть отдано `bytes`» — всего, с начала файла. */
  add(nowMs: number, bytes: number): void {
    const last = this.samples.at(-1);
    // Байты уменьшились (часть пошла заново) или время пошло назад — прежние
    // отметки к новой скорости не относятся.
    if (last && (bytes < last.bytes || nowMs < last.atMs || nowMs - last.atMs > GAP_MS)) {
      this.samples = [];
    }
    this.samples.push({ atMs: nowMs, bytes });
    // Оставляем одну отметку до начала окна: от неё считается скорость.
    const firstInWindow = this.samples.findIndex(
      (sample) => nowMs - sample.atMs < WINDOW_MS,
    );
    this.samples = this.samples.slice(Math.max(0, firstInWindow - 1));
  }

  /** Секунд до конца при нынешней скорости; `null` — оценки пока нет (мало
   * времени, скорость нулевая) или считать нечего. Никогда не NaN и не ∞. */
  secondsLeft(remainingBytes: number): number | null {
    const first = this.samples[0];
    const last = this.samples.at(-1);
    if (!first || !last || remainingBytes <= 0) return null;
    const spanMs = last.atMs - first.atMs;
    if (spanMs < MIN_SPAN_MS) return null;
    const bytesPerSecond = (last.bytes - first.bytes) / (spanMs / 1000);
    if (!(bytesPerSecond > 0)) return null;
    const seconds = remainingBytes / bytesPerSecond;
    return Number.isFinite(seconds) ? seconds : null;
  }
}

const SECONDS_IN_MINUTE = 60;
const MINUTES_IN_HOUR = 60;
// От часа считаем минуты по пять: «около 1 часа 20 минут», а не «1 час 17 минут».
const HOUR_ROUNDING_MINUTES = 5;

// После «около» — родительный падеж: «около 1 минуты», «около 5 минут».
const MINUTE_FORMS: PluralForms = {
  one: 'минуты',
  few: 'минут',
  many: 'минут',
  other: 'минут',
};
const HOUR_FORMS: PluralForms = {
  one: 'часа',
  few: 'часов',
  many: 'часов',
  other: 'часов',
};

const LESS_THAN_MINUTE_TEXT = 'меньше минуты';

export interface EtaPhrase {
  /** Ставить ли «около» перед `text`: «меньше минуты» его не берёт. */
  isApproximate: boolean;
  text: string;
}

/** Фраза для «осталось …»; `null` — оценки нет, показывать нечего. */
export function formatEtaPhrase(seconds: number | null): EtaPhrase | null {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return null;
  if (seconds < SECONDS_IN_MINUTE)
    return { isApproximate: false, text: LESS_THAN_MINUTE_TEXT };
  const minutes = Math.round(seconds / SECONDS_IN_MINUTE);
  if (minutes < MINUTES_IN_HOUR) {
    return { isApproximate: true, text: `${minutes} ${pluralRu(minutes, MINUTE_FORMS)}` };
  }
  const rounded = Math.round(minutes / HOUR_ROUNDING_MINUTES) * HOUR_ROUNDING_MINUTES;
  const hours = Math.floor(rounded / MINUTES_IN_HOUR);
  const rest = rounded % MINUTES_IN_HOUR;
  const hoursText = `${hours} ${pluralRu(hours, HOUR_FORMS)}`;
  const text =
    rest === 0 ? hoursText : `${hoursText} ${rest} ${pluralRu(rest, MINUTE_FORMS)}`;
  return { isApproximate: true, text };
}
