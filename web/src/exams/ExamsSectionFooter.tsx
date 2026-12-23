// Всё, что стоит на «Экзаменах» под списком: числа раздела с переходами
// (ExamsSectionStats.tsx) и дозагрузка постеров видео. Хуки чисел живут здесь
// же — кроме очереди проверки: её правит и массовое удаление (ExamsScreen.tsx).
//
// `isListSettled`: пока список не ответил впервые, блок не рисуется — под
// списком неизвестной длины он уезжал бы вверх (на проде на 233px). Запросы
// чисел при этом уже идут, компонент смонтирован.
import { formatExamImagesSummary } from '../exam-items/examImagesSummaryText';
import { ExamVideoBackfillCards } from '../exam-items/ExamVideoBackfillCards';
import { formatExamVideosSummary } from '../exam-items/examVideosSummaryText';
import { useExamImageStats } from '../exam-items/useExamImageStats';
import { useExamItemStatsSummary } from '../exam-items/useExamItemStatsSummary';
import { useExamVideoStats } from '../exam-items/useExamVideoStats';
import { formatAnswerVideosSummary } from '../grading/answerVideosSummaryText';
import { useAnswerVideoStats } from '../grading/useAnswerVideoStats';
import { useGradingPresets } from '../grading/useGradingPresets';
import { ExamsSectionStats } from './ExamsSectionStats';

interface ExamsSectionFooterProps {
  isListSettled: boolean;
  /** `null` — очередь проверки грузится или не загрузилась. */
  queueCount: number | null;
}

export function ExamsSectionFooter({
  isListSettled,
  queueCount,
}: ExamsSectionFooterProps) {
  const gradingPresets = useGradingPresets();
  const itemStatsSummary = useExamItemStatsSummary();
  const imageStats = useExamImageStats();
  const videoStats = useExamVideoStats();
  const answerVideoStats = useAnswerVideoStats();

  if (!isListSettled) return null;

  return (
    <>
      <ExamsSectionStats
        queueCount={queueCount}
        strugglingCount={itemStatsSummary.summary?.strugglingCount ?? null}
        imagesSummary={formatExamImagesSummary(imageStats.stats)}
        videosSummary={formatExamVideosSummary(videoStats.stats)}
        presetsCount={gradingPresets.presets?.length ?? null}
        answerVideosSummary={formatAnswerVideosSummary(answerVideoStats.stats)}
      />

      <ExamVideoBackfillCards stats={videoStats.stats} onFinished={videoStats.reload} />
    </>
  );
}
