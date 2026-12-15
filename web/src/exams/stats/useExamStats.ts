// Данные статистики экзамена. Хук монтируется вместе с ExamStats.tsx, а тот
// грузится только после «Показать статистику» (ExamStatsSection.tsx): запрос
// тяжёлый — считает работы всех учеников, — и открывать страницу экзамена им
// каждый раз незачем.
import type { ExamStatsDto } from '@xuanxue/shared';
import { apiRoute } from '../../api/apiRoute';
import { useAbortableFetch } from '../../hooks/useAbortableFetch';

const LOAD_ERROR_MESSAGE =
  'Не удалось загрузить статистику экзамена. Попробуйте ещё раз.';

export interface UseExamStatsResult {
  stats: ExamStatsDto | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

export function useExamStats(examId: string): UseExamStatsResult {
  const { data, loading, error, reload } = useAbortableFetch(
    (signal) => apiRoute('GET /exams/:id/stats', { params: { id: examId }, signal }),
    LOAD_ERROR_MESSAGE,
  );
  return { stats: data, loading, error, reload };
}
