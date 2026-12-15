// Динамика: сданные работы по месяцам горизонтальными полосками. Без
// библиотеки графиков — div с шириной в процентах от самого длинного месяца.
import type { ExamStatsDto } from '@xuanxue/shared';
import { RichText } from '../../components/RichText';
import { oneCardListStyle } from '../../components/listCardStyles';
import { formatMonthLine, monthBarPercent, pickMonths } from './examStatsQuestions';
import { statGroupStyle, statRowStyle, statSubheadingStyle } from './statRowStyles';

const MONTHS_TITLE = 'Сданные работы по месяцам';

const barTrackStyle = {
  marginTop: 6,
  height: 6,
  borderRadius: 3,
  background: 'var(--panel)',
} as const;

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
            <div aria-hidden="true" style={barTrackStyle}>
              <div
                style={{
                  width: `${monthBarPercent(month, months)}%`,
                  height: '100%',
                  borderRadius: 3,
                  background: 'var(--terracotta)',
                }}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
