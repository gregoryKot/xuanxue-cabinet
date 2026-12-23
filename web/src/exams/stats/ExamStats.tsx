// Содержимое раздела «Статистика» экзамена: главное число сверху, дальше
// короткие факты, автопроверка, вопросы и динамика. Грузится лениво и только по кнопке
// (ExamStatsSection.tsx), поэтому в стартовый бандл не попадает.
import { LoadErrorBanner } from '../../components/LoadErrorBanner';
import { RichText } from '../../components/RichText';
import { SkeletonLines } from '../../components/Skeleton';
import { formatEmptyNote, formatFacts, formatHeadline } from './examStatsText';
import { ExamStatsAutoCheck } from './ExamStatsAutoCheck';
import { ExamStatsFacts } from './ExamStatsFacts';
import { ExamStatsMonths } from './ExamStatsMonths';
import { ExamStatsQuestions } from './ExamStatsQuestions';
import { statMutedStyle } from './statRowStyles';
import { useExamStats } from './useExamStats';

const headlineStyle = {
  margin: 0,
  fontFamily: 'var(--font-display)',
  fontSize: 22,
  fontWeight: 700,
} as const;
const columnStyle = { display: 'flex', flexDirection: 'column', gap: 16 } as const;

export function ExamStats({ examId }: { examId: string }) {
  const { stats, loading, error, reload } = useExamStats(examId);

  if (error) return <LoadErrorBanner message={error} onRetry={() => void reload()} />;
  if (loading || !stats) return <SkeletonLines widths={['60%', '90%', '75%']} />;

  const headline = formatHeadline(stats);
  const emptyNote = formatEmptyNote(stats);

  return (
    <div style={columnStyle}>
      {headline && (
        <p style={headlineStyle}>
          <RichText text={headline} />
        </p>
      )}
      {emptyNote && <p style={{ ...statMutedStyle, fontSize: 16 }}>{emptyNote}</p>}
      {/* Автопроверка — сразу под главным числом: «сколько работ без ошибок»
          владелец смотрит первым (отзыв 2026-12-15). */}
      <ExamStatsAutoCheck stats={stats} />
      <ExamStatsFacts lines={formatFacts(stats)} />
      <ExamStatsQuestions questions={stats.questions} />
      <ExamStatsMonths stats={stats} />
    </div>
  );
}
