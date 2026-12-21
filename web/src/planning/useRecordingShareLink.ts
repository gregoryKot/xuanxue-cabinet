// Логика блока «ссылка на запись» на странице занятия (ADR-0204): состояние
// ссылки видео, открыть и закрыть. Число запусков живёт на сервере и после
// закрытия не обнуляется, поэтому «закрыто» оставляет его на месте.
import { useState } from 'react';
import type { LessonVideoShareStateDto } from '@xuanxue/shared';
import { apiRoute } from '../api/apiRoute';
import { ApiError } from '../api/http';
import { useAbortableFetch } from '../hooks/useAbortableFetch';

const LOAD_FAILED_MESSAGE =
  'Не удалось узнать, открыта ли ссылка. Проверьте связь и попробуйте ещё раз.';
const OPEN_FAILED_MESSAGE = 'Не удалось открыть доступ. Попробуйте ещё раз.';
const CLOSE_FAILED_MESSAGE = 'Не удалось закрыть доступ. Попробуйте ещё раз.';

export interface UseRecordingShareLinkResult {
  share: LessonVideoShareStateDto | null;
  loading: boolean;
  loadError: string | null;
  reload: () => Promise<void>;
  pending: boolean;
  /** Сбой открытия или закрытия; пропадает при следующей попытке. */
  actionError: string | null;
  /** `true` — получилось; при сбое причина лежит в `actionError`. */
  open: () => Promise<boolean>;
  close: () => Promise<boolean>;
}

function messageOf(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

export function useRecordingShareLink(
  videoId: string,
  lessonId: string,
): UseRecordingShareLinkResult {
  const { data, loading, error, reload, applyData } = useAbortableFetch(
    (signal) =>
      apiRoute('GET /lesson-videos/:id/share-link', { params: { id: videoId }, signal }),
    LOAD_FAILED_MESSAGE,
  );
  const [pending, setPending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  async function run(action: () => Promise<void>, fallback: string): Promise<boolean> {
    setPending(true);
    setActionError(null);
    try {
      await action();
      return true;
    } catch (err) {
      setActionError(messageOf(err, fallback));
      return false;
    } finally {
      setPending(false);
    }
  }

  const open = () =>
    run(async () => {
      const link = await apiRoute('POST /lesson-videos/:id/share-link', {
        params: { id: videoId },
        body: { lessonId },
      });
      applyData(link);
    }, OPEN_FAILED_MESSAGE);

  const close = () =>
    run(async () => {
      await apiRoute('DELETE /lesson-videos/:id/share-link', { params: { id: videoId } });
      applyData((prev) => ({ token: null, views: prev?.views ?? 0 }));
    }, CLOSE_FAILED_MESSAGE);

  return {
    share: data,
    loading,
    loadError: error,
    reload,
    pending,
    actionError,
    open,
    close,
  };
}
