// Логика страницы `/r/:token` (ADR-0204): метаданные записи без входа и счёт
// просмотра. Формат токена проверяется до запроса: мусор в адресе не идёт в
// сеть, а сразу показывает тот же отказ, что и закрытая ссылка (SECURITY §3).
import { useCallback, useEffect, useState } from 'react';
import {
  PUBLIC_RECORDING_BAD_ADDRESS_MESSAGE,
  PUBLIC_RECORDING_TOKEN_PATTERN,
  type PublicRecordingDto,
} from '@xuanxue/shared';
import { apiRoute } from '../api/apiRoute';
import { ApiError } from '../api/http';

export const RECORDING_LOAD_FAILED_MESSAGE =
  'Не удалось открыть запись. Проверьте связь и попробуйте ещё раз.';

// Сервер отвечает 404 на любой отказ, 400 — если сам отверг форму токена.
const NOT_FOUND_STATUSES: readonly number[] = [400, 404];

type PublicRecordingState =
  | { status: 'loading' }
  | { status: 'ready'; recording: PublicRecordingDto }
  | { status: 'notFound'; message: string }
  | { status: 'error'; message: string };

// Адрес не по формату токена: ссылку обрезали или набрали руками, а не закрыли.
const BAD_ADDRESS_STATE: PublicRecordingState = {
  status: 'notFound',
  message: PUBLIC_RECORDING_BAD_ADDRESS_MESSAGE,
};

function stateFromError(err: unknown): PublicRecordingState {
  if (err instanceof ApiError && NOT_FOUND_STATUSES.includes(err.status)) {
    return { status: 'notFound', message: err.message };
  }
  const message = err instanceof ApiError ? err.message : RECORDING_LOAD_FAILED_MESSAGE;
  return { status: 'error', message };
}

function initialState(token: string): PublicRecordingState {
  return PUBLIC_RECORDING_TOKEN_PATTERN.test(token)
    ? { status: 'loading' }
    : BAD_ADDRESS_STATE;
}

export interface UsePublicRecordingResult {
  state: PublicRecordingState;
  retry: () => void;
  /** Тихая проверка, что ссылку не закрыли: зовётся, когда плеер отказал.
   * Плеер не отличает 404 файла от обрыва связи, а метаданные отличают.
   * Ответ 404 переводит страницу в «ссылка не работает»; любой другой исход
   * (связь, 5xx, запись на месте) экран не трогает — иначе обрыв связи гонял
   * бы страницу по кругу. */
  recheck: () => void;
  /** Один запуск просмотра для счётчика учителя. Сбой молчит: зритель важнее числа. */
  countView: () => void;
}

export function usePublicRecording(token: string): UsePublicRecordingResult {
  const [state, setState] = useState<PublicRecordingState>(() => initialState(token));
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const first = initialState(token);
    setState(first);
    if (first.status !== 'loading') return;

    const controller = new AbortController();
    apiRoute('GET /public/recordings/:token', {
      params: { token },
      signal: controller.signal,
    })
      .then((recording) => setState({ status: 'ready', recording }))
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setState(stateFromError(err));
      });
    return () => controller.abort();
  }, [token, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  const recheck = useCallback(() => {
    apiRoute('GET /public/recordings/:token', { params: { token } }).catch(
      (err: unknown) => {
        const next = stateFromError(err);
        if (next.status === 'notFound') setState(next);
      },
    );
  }, [token]);

  const countView = useCallback(() => {
    apiRoute('POST /public/recordings/:token/views', { params: { token } }).catch(
      () => undefined,
    );
  }, [token]);

  return { state, retry, recheck, countView };
}
