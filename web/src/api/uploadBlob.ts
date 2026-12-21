// Отправка сырого тела (часть видео) через XMLHttpRequest — единственный способ
// получить события прогресса отправки: fetch отдаёт их только после ответа, и
// полоса прыгала бы по частям в 8 МиБ (ADR-0165). Поведение то же, что у
// apiFetch (http.ts): те же заголовки, cookie, разбор конверта ошибки в тот же
// ApiError, таймаут и отмена вызывающим. Лежит в api/ рядом с http.ts:
// `XMLHttpRequest` eslint пускает только сюда. Тест «зеркало ошибок» —
// uploadBlob.test.ts.
import {
  ApiError,
  failureFromEnvelope,
  NETWORK_ERROR_MESSAGE,
  parseEnvelope,
  TIMEOUT_ERROR_MESSAGE,
} from './apiError';
import { buildApiHeaders, noteApiResponse } from './apiRequestSupport';

const NO_CONTENT_STATUS = 204;
const OK_STATUS_MIN = 200;
const OK_STATUS_MAX = 299;

export interface UploadBlobInit {
  method: string;
  body: Blob;
  signal?: AbortSignal;
  timeoutMs: number;
  /** Сколько байт тела браузер уже отдал в сеть (от 0 до размера тела). */
  onUploadProgress: (loadedBytes: number) => void;
}

/** `path` — без `/api`, как у `apiFetch`. */
export function uploadBlob<T>(path: string, init: UploadBlobInit): Promise<T> {
  const { method, body, signal, timeoutMs, onUploadProgress } = init;
  return new Promise<T>((resolve, reject) => {
    // Как fetch с уже отменённым signal: до сети дело не доходит.
    if (signal?.aborted) {
      reject(new ApiError(NETWORK_ERROR_MESSAGE, 0, 'network'));
      return;
    }
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    const finish = (settle: () => void) => {
      signal?.removeEventListener('abort', abort);
      settle();
    };
    const fail = (message: string) =>
      finish(() => reject(new ApiError(message, 0, 'network')));

    xhr.open(method, `/api${path}`);
    xhr.withCredentials = true;
    xhr.timeout = timeoutMs;
    for (const [name, value] of Object.entries(buildApiHeaders(method, body))) {
      xhr.setRequestHeader(name, value);
    }
    xhr.upload.onprogress = (event) =>
      onUploadProgress(Math.min(event.loaded, body.size));
    xhr.onload = () =>
      finish(() => {
        noteApiResponse((name) => xhr.getResponseHeader(name));
        if (xhr.status === NO_CONTENT_STATUS) return resolve(undefined as T);
        if (xhr.status >= OK_STATUS_MIN && xhr.status <= OK_STATUS_MAX) {
          try {
            return resolve(JSON.parse(xhr.responseText) as T);
          } catch (error) {
            return reject(error instanceof Error ? error : new Error(String(error)));
          }
        }
        const retryAfter = xhr.getResponseHeader('Retry-After');
        reject(
          failureFromEnvelope(parseEnvelope(xhr.responseText), xhr.status, retryAfter),
        );
      });
    xhr.onerror = () => fail(NETWORK_ERROR_MESSAGE);
    xhr.onabort = () => fail(NETWORK_ERROR_MESSAGE);
    xhr.ontimeout = () => fail(TIMEOUT_ERROR_MESSAGE);
    signal?.addEventListener('abort', abort, { once: true });
    xhr.send(body);
  });
}
