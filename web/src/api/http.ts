// Единственная точка сетевых запросов (CLAUDE.md, «одна механика — один
// компонент»): eslint запрещает глобальный fetch вне web/src/api/**, чтобы
// формат ошибок и credentials не разъезжались по компонентам.
import { combineAbortSignals } from './abortSignals';
// ApiError и setUnauthorizedListener живут в apiError.ts — реэкспортированы
// отсюда, чтобы весь остальной код кабинета по-прежнему брал их одной строкой
// из http.ts, единственной точки сети (CLAUDE.md «Одна механика — один
// компонент»).
import {
  ApiError,
  failureFromEnvelope,
  NETWORK_ERROR_MESSAGE,
  setUnauthorizedListener,
  TIMEOUT_ERROR_MESSAGE,
  type ErrorEnvelope,
} from './apiError';
import { buildApiHeaders, noteApiResponse } from './apiRequestSupport';
import { takePrefetched } from './prefetchCache';
import { uploadBlob } from './uploadBlob';

export {
  ApiError,
  NETWORK_ERROR_MESSAGE,
  setUnauthorizedListener,
  TIMEOUT_ERROR_MESSAGE,
};

type ApiMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

interface ApiFetchInit {
  method?: ApiMethod;
  body?: unknown;
  signal?: AbortSignal;
  /** Пережить выгрузку страницы: такой запрос браузер не обрывает вместе с
   * вкладкой. По спецификации тело ограничено 64 КиБ на все живые
   * keepalive-запросы разом, поэтому ставится точечно — отчёт о сбое
   * (ADR-0071), а не все подряд. */
  keepalive?: boolean;
  /** Свой таймаут вместо `API_TIMEOUT_MS`, см. `UPLOAD_TIMEOUT_MS`. */
  timeoutMs?: number;
  /** Только для тела `Blob`: запрос уходит через XHR (uploadBlob.ts) и
   * сообщает, сколько байт тела уже отдано в сеть. */
  onUploadProgress?: (loadedBytes: number) => void;
}

// Аудит 2026-09-21: без своего таймера зависший TCP/TLS или не отвечающий
// сервер держал `await fetch` до системного таймаута браузера (минуты) —
// скелетон/кнопка висли в pending без ошибки и без повтора. На бэке так уже
// у каждого исходящего fetch (`AbortSignal.timeout`).
export const API_TIMEOUT_MS = 30_000;
// Загрузка файла (сырое тело Blob) на плохой связи ученика в API_TIMEOUT_MS
// не укладывается — ставится явным `timeoutMs` в местах загрузки.
export const UPLOAD_TIMEOUT_MS = 120_000;
// Потолок спецификации fetch — 64 КиБ на все живые keepalive-запросы разом;
// сверх него Chrome бросает TypeError, не отправив ничего. Запас — 4 КиБ.
export const KEEPALIVE_BODY_MAX_BYTES = 60 * 1024;

/**
 * Запрос к API с префиксом `/api`. Бросает `ApiError` на сетевой сбой,
 * на не-2xx ответ (парсит конверт бэкенда) и на 204 возвращает `undefined`.
 */
export async function apiFetch<T>(path: string, init: ApiFetchInit = {}): Promise<T> {
  const { method = 'GET', body, signal, keepalive, onUploadProgress } = init;
  const { timeoutMs = API_TIMEOUT_MS } = init;

  // Данные первого экрана могли начать грузиться раньше, чем этот компонент
  // успел смонтироваться (prefetchFirstScreen.ts кладёт их сюда сразу после
  // ответа /auth/me, параллельно с чанком экрана) — забираем уже летящий
  // промис вместо второго запроса на тот же адрес (prefetchCache.ts). Только
  // GET: мутацию с эффектом на сервере кэш предзагрузки не подменяет никогда.
  if (method === 'GET') {
    const prefetched = takePrefetched(path);
    if (prefetched) return prefetched as Promise<T>;
  }

  // Тело Blob уходит как есть, без JSON.stringify (картинка варианта ответа,
  // ADR-0035; часть видео, ADR-0165). С колбэком прогресса — через XHR.
  if (onUploadProgress && body instanceof Blob) {
    return uploadBlob<T>(path, { method, body, signal, timeoutMs, onUploadProgress });
  }
  const isBlobBody = body instanceof Blob;
  const headers = buildApiHeaders(method, body);

  // Свой таймер, не только signal вызывающего — сеть, которая не рвётся, а
  // просто не отвечает, держала бы fetch до таймаута браузера. combineAbort-
  // Signals — только когда внешний signal реально есть.
  const timeoutController = new AbortController();
  const timer = setTimeout(() => timeoutController.abort(), timeoutMs);
  const requestSignal = signal
    ? combineAbortSignals([timeoutController.signal, signal])
    : timeoutController.signal;

  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      credentials: 'include',
      body: isBlobBody || body === undefined ? body : JSON.stringify(body),
      signal: requestSignal,
      keepalive,
    });
  } catch {
    // Отличаем свой таймаут от отмены вызывающим: сработал наш таймер, а не
    // внешний signal — сервер завис, а не запрос отменили нарочно
    // (useAbortableFetch отменяет устаревшие запросы через свой signal).
    // Отмену вызывающим оставляем как раньше — тем же ApiError, тем же текстом.
    if (timeoutController.signal.aborted && !signal?.aborted) {
      throw new ApiError(TIMEOUT_ERROR_MESSAGE, 0, 'network');
    }
    throw new ApiError(NETWORK_ERROR_MESSAGE, 0, 'network');
  } finally {
    clearTimeout(timer);
  }

  noteApiResponse((name) => response.headers.get(name));

  if (response.status === 204) return undefined as T;

  if (!response.ok) {
    const envelope = await response.json().then(
      (parsed: ErrorEnvelope) => parsed,
      () => null,
    );
    // 401-слушатель и сборка ApiError — в apiError.ts (аудит 2026-09-27).
    throw failureFromEnvelope(
      envelope,
      response.status,
      response.headers.get('Retry-After'),
    );
  }

  return (await response.json()) as T;
}
