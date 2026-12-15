// Динамика: сданные работы по месяцам горизонтальными полосками (ExamStatsBar,
// ширина — в процентах от самого длинного месяца).
import type { ExamStatsDto } from '@xuanxue/shared';
import { RichText } from '../../components/RichText';
import { oneCardListStyle } from '../../components/listCardStyles';
import { ExamStatsBar } from './ExamStatsBar';
import { formatMonthLine, monthBarPercent, pickMonths } from './examStatsQuestions';
import { statGroupStyle, statRowStyle, statSubheadingStyle } from './statRowStyles';

const MONTHS_TITLE = 'Сданные работы по месяцам';

export function ExamStatsMonths({ stats }: { stats: ExamStatsDto }) {
  const months = pickMonths(stats);
  if (!months) return null;
  return (
    <div style={statGroupStyle}>
      <h3 style={statSubheadingStyle}>{MONTHS_TITLE}</h3>
      <ul style={oneCardListStyle}>
        {months.map((month, index) => (
          <li key={month.month} style={statRowStyle(index === months.length - 1)}>
            <RichText text={formatMonthLine(month)} />
            <ExamStatsBar percent={monthBarPercent(month, months)} />
          </li>
        ))}
      </ul>
    </div>
  );
}
