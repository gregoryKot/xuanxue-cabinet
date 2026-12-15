// Содержимое раздела «Статистика» экзамена: главное число сверху, дальше
// короткие факты, вопросы и динамика. Грузится лениво и только по кнопке
// (ExamStatsSection.tsx), поэтому в стартовый бандл не попадает.
import { LoadErrorBanner } from '../../components/LoadErrorBanner';
import { RichText } from '../../components/RichText';
import { SkeletonLines } from '../../components/Skeleton';
import { formatEmptyNote, formatFacts, formatHeadline } from './examStatsText';
import { ExamStatsFacts } from './ExamStatsFacts';
import { ExamStatsMonths } from './ExamStatsMonths';
import { ExamStatsQuestions } from './ExamStatsQuestions';
import { statMutedStyle } from './statRowStyles';
import { useExamStats } from './useExamStats';

const headlineStyle = {
  margin: 0,
  fontFamily: 'var(--font-display)',
  fontSize: 26,
  fontWeight: 500,
} as const;
const columnStyle = { display: 'flex', flexDirection: 'column', gap: 16 } as const;

export function ExamStats({ examId }: { examId: string }) {
  const { stats, loading, error, reload } = useExamStats(examId);

  if (loading) return <SkeletonLines widths={['60%', '90%', '75%']} />;
  if (error) return <LoadErrorBanner message={error} onRetry={() => void reload()} />;
  if (!stats) return null;

  const headline = formatHeadline(stats);
  const emptyNote = formatEmptyNote(stats);

  return (
    <div style={columnStyle}>
      {headline && (
        <p style={headlineStyle}>
          <RichText text={headline} />
        </p>
      )}
      {emptyNote && <p style={{ ...statMutedStyle, fontSize: 15 }}>{emptyNote}</p>}
      <ExamStatsFacts lines={formatFacts(stats)} />
      <ExamStatsQuestions questions={stats.questions} />
      <ExamStatsMonths stats={stats} />
    </div>
  );
}
