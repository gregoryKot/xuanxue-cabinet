// Незаконченные загрузки записи этого занятия (ADR-0209): `GET /recording-uploads?lessonId=`,
// отмена `DELETE` и пометка «её ведёт другая вкладка» (Web Locks, recordingUploadLock.ts).
// Нужна, когда учитель закрыл вкладку или ушёл на телефон: файл на сервере остался
// частично, и экран предлагает выбрать тот же файл и продолжить.
import { useCallback, useEffect, useState } from 'react';
import type { PendingRecordingUploadDto } from '@xuanxue/shared';
import { apiRoute } from '../api/apiRoute';
import { ApiError } from '../api/http';
import { useAbortableFetch } from '../hooks/useAbortableFetch';
import { useLatest } from '../hooks/useLatest';
import { isUploadRunningElsewhere } from './recordingUploadLock';

const LOAD_ERROR_MESSAGE = 'Не удалось проверить незаконченные загрузки.';
const REMOVE_ERROR_MESSAGE = 'Не удалось убрать загрузку. Попробуйте ещё раз.';
const NOT_FOUND_STATUS = 404;

export function usePendingRecordingUploads(lessonId: string) {
  const { data, reload, applyData } = useAbortableFetch(
    (signal) => apiRoute('GET /recording-uploads', { query: { lessonId }, signal }),
    LOAD_ERROR_MESSAGE,
  );
  // Свежие первыми (сервер): занятию нужна одна, самая новая.
  const pending: PendingRecordingUploadDto | null = data?.[0] ?? null;
  const pendingId = pending?.id ?? null;
  const [isElsewhere, setElsewhere] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const [isChecked, setChecked] = useState(false);
  const reloadRef = useLatest(reload);

  // Замок смотрим при открытии и каждый раз, как учитель вернулся на вкладку: другая вкладка
  // могла закончить или бросить загрузку. Пока ответа нет, карточку не рисуем (isCheckingLock).
  useEffect(() => {
    setElsewhere(false);
    setChecked(false);
    if (pendingId === null) return;
    let isCurrent = true;
    let wasElsewhere = false;
    const check = () => {
      void isUploadRunningElsewhere(pendingId).then((value) => {
        if (!isCurrent) return;
        setElsewhere(value);
        setChecked(true);
        // Та вкладка отпустила загрузку: возможно, она уже собрана — список надо перечитать.
        if (wasElsewhere && !value) void reloadRef.current();
        wasElsewhere = value;
      });
    };
    check();
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      isCurrent = false;
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [pendingId, reloadRef]);

  const remove = useCallback(
    async (videoId: string) => {
      setRemoveError(null);
      try {
        await apiRoute('DELETE /recording-uploads/:videoId', { params: { videoId } });
      } catch (err) {
        // 404: загрузку уже убрали или она успела собраться — из списка она всё равно уходит.
        const isGone = err instanceof ApiError && err.status === NOT_FOUND_STATUS;
        if (!isGone) {
          setRemoveError(REMOVE_ERROR_MESSAGE);
          return;
        }
      }
      // ADR-0087: убранную загрузку вычёркиваем локально, второй GET списка не нужен.
      applyData((prev) => prev?.filter((item) => item.id !== videoId) ?? prev);
    },
    [applyData],
  );

  return {
    pending,
    /** Весь список; `null` — ещё не загружен. */
    list: data,
    isCheckingLock: pendingId !== null && !isChecked,
    isElsewhere,
    removeError,
    remove,
    reload,
  };
}
