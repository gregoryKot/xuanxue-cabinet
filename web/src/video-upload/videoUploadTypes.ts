// Договор между общим загрузчиком видео и тем, кто его использует (ADR-0165):
// загрузчик знает порядок «старт → части → завершение», а к какому маршруту
// сервера это ведёт — решает транспорт вида видео (ответ ученика —
// attempt/answerVideoTransport.ts, видео вопроса учителя подключится так же).
// Только типы: форму ответа старта описываем здесь структурно, а не берём из
// shared/, чтобы загрузчик не зависел от DTO одного вида видео. Тело `complete`
// общее у всех видов (CompleteVideoUploadInput), его берём из shared/ как есть.
import type { CompleteVideoUploadInput } from '@xuanxue/shared';

/** Ответ сервера на старт и на каждую принятую часть (для ответа ученика —
 * `AnswerVideoUploadDto`, он совместим по структуре). */
export interface VideoUploadSession {
  id: string;
  partBytes: number;
  partCount: number;
  /** Номера уже принятых частей — по ним браузер продолжает с первой
   * недостающей (ADR-0137). */
  receivedParts: number[];
}

/** Что загрузчик передаёт в каждый сетевой вызов транспорта: отмену и,
 * для частей, свой таймаут и колбэк прогресса отправки (videoUploadRunner.ts). */
interface VideoUploadRequest {
  signal: AbortSignal;
  timeoutMs?: number;
  /** Сколько байт части уже отдано в сеть; транспорт передаёт его маршруту
   * как есть (`...request`), дальше — api/uploadBlob.ts. */
  onUploadProgress?: (loadedBytes: number) => void;
}

export interface VideoUploadTransport<TResult extends object> {
  /** Заводит загрузку или находит незаконченную того же файла (по отпечатку). */
  start: (
    input: { sizeBytes: number; fingerprint: string },
    request: VideoUploadRequest,
  ) => Promise<VideoUploadSession>;
  uploadPart: (
    uploadId: string,
    partNumber: number,
    body: Blob,
    request: VideoUploadRequest,
  ) => Promise<VideoUploadSession>;
  /** Завершает загрузку; `TResult` — то, что вид видео кладёт на экран.
   * Объект, не пустое значение: `undefined` у прогона значит «шаг не удался».
   * `input.poster` — JPEG кадра в base64, если браузер успел его снять
   * (ADR-0165); `input.codec` — кодек отправленного файла, если известен
   * (ADR-0189). Без них видео сохраняется так же. */
  complete: (
    uploadId: string,
    input: CompleteVideoUploadInput,
    request: VideoUploadRequest,
  ) => Promise<TResult>;
}

/** Сколько частей принято и сколько байт текущей части уже ушло в сеть: доля
 * считается по байтам (uploadProgressText.ts), а не по частям в 8 МиБ. */
export interface VideoUploadProgressUpdate {
  sentParts: number;
  partCount: number;
  partBytes: number;
  /** Байты части, которая уходит прямо сейчас; 0 — между частями. */
  inFlightBytes: number;
}
