// Незаконченные загрузки записи этого занятия (ADR-0209): `GET /recording-uploads?lessonId=`,
// отмена `DELETE` и пометка «её ведёт другая вкладка» (Web Locks, recordingUploadLock.ts).
// Нужна, когда учитель закрыл вкладку или ушёл на телефон: файл на сервере остался
// частично, и экран предлагает выбрать тот же файл и продолжить.
import { useCallback, useEffect, useState } from 'react';
import type { PendingRecordingUploadDto } from '@xuanxue/shared';
import { apiRoute } from '../api/apiRoute';
import { ApiError } from '../api/http';
import { useAbortableFetch } from '../hooks/useAbortableFetch';
import { isUploadRunningElsewhere } from './recordingUploadLock';

const LOAD_ERROR_MESSAGE = 'Не удалось проверить незаконченные загрузки.';
const REMOVE_ERROR_MESSAGE = 'Не удалось убрать загрузку. Попробуйте ещё раз.';
const NOT_FOUND_STATUS = 404;

export function usePendingRecordingUploads(lessonId: string) {
  const { data, reload } = useAbortableFetch(
    (signal) => apiRoute('GET /recording-uploads', { query: { lessonId }, signal }),
    LOAD_ERROR_MESSAGE,
  );
  // Свежие первыми (сервер): занятию нужна одна, самая новая.
  const pending: PendingRecordingUploadDto | null = data?.[0] ?? null;
  const pendingId = pending?.id ?? null;
  const [isElsewhere, setElsewhere] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  useEffect(() => {
    setElsewhere(false);
    if (pendingId === null) return;
    let isCurrent = true;
    void isUploadRunningElsewhere(pendingId).then((value) => {
      if (isCurrent) setElsewhere(value);
    });
    return () => {
      isCurrent = false;
    };
  }, [pendingId]);

  const remove = useCallback(
    async (videoId: string) => {
      setRemoveError(null);
      try {
        await apiRoute('DELETE /recording-uploads/:videoId', { params: { videoId } });
      } catch (err) {
        // 404: загрузку уже убрали или она успела собраться — списку всё равно нужен свежий вид.
        const isGone = err instanceof ApiError && err.status === NOT_FOUND_STATUS;
        if (!isGone) setRemoveError(REMOVE_ERROR_MESSAGE);
      }
      await reload();
    },
    [reload],
  );

  return { pending, isElsewhere, removeError, remove, reload };
}
