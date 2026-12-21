// Состояние загрузки видео для экрана (ADR-0137): фазы и счётчики, из которых
// рисуется полоса прогресса (VideoUploadProgress.tsx). Отдельный файл от хука
// (useVideoUpload.ts), чтобы вёрстка не тянула хук ради типа.
import type { FormError } from '../components/FormServerError';

type VideoUploadPhase =
  'idle' | 'compressing' | 'uploading' | 'waiting' | 'cancelled' | 'done' | 'failed';

export interface VideoUploadState {
  phase: VideoUploadPhase;
  /** Число частей, уже принятых сервером. */
  sentParts: number;
  partCount: number;
  totalBytes: number;
  partBytes: number;
  /** Байты принятых частей и байты части, которая уходит сейчас (XHR-прогресс,
   * api/uploadBlob.ts): процент считается по ним, а не по числу частей. */
  confirmedBytes: number;
  inFlightBytes: number;
  /** Наибольший процент за эту загрузку: по нему объявляется скринридеру
   * (откат 76 → 74 не повторяет объявление, докачка с 60 % не проходит круг
   * заново). Новая загрузка начинает с нуля. */
  peakPercent: number;
  /** Оценка «осталось, секунд» (uploadEta.ts); `null` — оценки пока нет. */
  etaSeconds: number | null;
  /** Только `phase: 'compressing'` — доля готовности сжатия 0..1 (ADR-0165). */
  compressProgress: number;
  /** Только `phase: 'compressing'` — показывать ли «Отправить без сжатия». Кнопки
   * нет: у исходника, который сервер всё равно отвергнет (больше потолка вида
   * видео); у видео не в H.264, которое у части зрителей не откроется (ADR-0188);
   * и пока кодек не прочитан — она появляется, когда он оказался H.264. */
  canSkipCompression: boolean;
  /** Только `phase: 'failed'` — текст сервера или общий запасной. */
  error: FormError | null;
}

export const IDLE_VIDEO_UPLOAD_STATE: VideoUploadState = {
  phase: 'idle',
  sentParts: 0,
  partCount: 0,
  totalBytes: 0,
  partBytes: 0,
  confirmedBytes: 0,
  inFlightBytes: 0,
  peakPercent: 0,
  etaSeconds: null,
  compressProgress: 0,
  canSkipCompression: false,
  error: null,
};

/** Видео в работе прямо сейчас: сжимается, грузится или стоит на паузе до повтора — по
 * этому признаку экран прячет выбор файла и показывает полосу, подвал формы
 * отказывает «Отправить» (useUploadActiveMark.ts, аудит 2026-10-01), а экран
 * телефона не гаснет (useScreenWakeLock.ts). Новая фаза «в работе»
 * добавляется здесь — и получает все три сразу. */
export function isVideoUploadActive(state: VideoUploadState): boolean {
  return (
    state.phase === 'compressing' ||
    state.phase === 'uploading' ||
    state.phase === 'waiting'
  );
}

/** Пауза перед повтором: оборванная часть на экране не показывается — только
 * принятые байты, без «осталось» (после возобновления часть идёт с нуля). */
export function toWaitingState(prev: VideoUploadState): VideoUploadState {
  return { ...prev, phase: 'waiting', inFlightBytes: 0, etaSeconds: null };
}
