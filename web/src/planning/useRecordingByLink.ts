// Запись занятия одной ссылкой, без файла (`POST /lessons/:id/recording`): ответ — занятие целиком,
// список записей берётся из него. Файл идёт другим путём (useRecordingForm.ts, ADR-0207).
import { useState } from 'react';
import type { RecordingDto } from '@xuanxue/shared';
import { apiRoute } from '../api/apiRoute';
import { ApiError } from '../api/http';
import { toAddRecordingInput, validateRecordingForm } from './recordingFormInput';

const ADD_RECORDING_ERROR = 'Не удалось добавить запись. Попробуйте ещё раз.';

interface UseRecordingByLinkParams {
  lessonId: string;
  title: string;
  url: string;
  onRecordings: (recordings: RecordingDto[]) => void;
  /** Запись встала: поля формы можно очищать. */
  onAdded: () => void;
}

export function useRecordingByLink({
  lessonId,
  title,
  url,
  onRecordings,
  onAdded,
}: UseRecordingByLinkParams) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, setPending] = useState(false);

  async function add(): Promise<void> {
    const invalid = validateRecordingForm(url);
    setError(invalid);
    if (invalid) return;
    setPending(true);
    try {
      const lesson = await apiRoute('POST /lessons/:id/recording', {
        params: { id: lessonId },
        body: toAddRecordingInput(title, url),
      });
      onRecordings(lesson.recordings);
      onAdded();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : ADD_RECORDING_ERROR);
    } finally {
      setPending(false);
    }
  }

  return { error, isPending, add };
}
