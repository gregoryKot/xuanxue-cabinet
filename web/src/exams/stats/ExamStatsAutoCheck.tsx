// Блок «Автопроверка»: сколько работ без ошибок и как работы делятся по доле
// верных ответов. Нет `autoCheck` — блока нет (ADR-0025).
import type { ExamStatsDto } from '@xuanxue/shared';
import { RichText } from '../../components/RichText';
import { oneCardListStyle } from '../../components/listCardStyles';
import { ExamStatsBar } from './ExamStatsBar';
import {
  AUTO_CHECK_NOTE,
  AUTO_CHECK_TITLE,
  bucketBarPercent,
  formatAutoCheckMedian,
  formatAutoCheckPerfect,
  formatBucketLine,
} from './examStatsAutoCheck';
import {
  statGroupStyle,
  statMutedStyle,
  statRowStyle,
  statSubheadingStyle,
} from './statRowStyles';

export function ExamStatsAutoCheck({ stats }: { stats: ExamStatsDto }) {
  const { autoCheck } = stats;
  if (!autoCheck) return null;
  const { buckets } = autoCheck;
  return (
    <div style={statGroupStyle}>
      <h3 style={statSubheadingStyle}>{AUTO_CHECK_TITLE}</h3>
      <p style={{ margin: 0, fontSize: 17 }}>
        <RichText text={formatAutoCheckPerfect(autoCheck)} />
      </p>
      <p style={{ margin: 0, fontSize: 15 }}>
        <RichText text={formatAutoCheckMedian(autoCheck)} />
      </p>
      <ul style={oneCardListStyle}>
        {buckets.map((bucket, index) => (
          <li key={bucket.fromPercent} style={statRowStyle(index === buckets.length - 1)}>
            <RichText text={formatBucketLine(bucket, buckets[index - 1])} />
            <ExamStatsBar percent={bucketBarPercent(bucket, buckets)} />
          </li>
        ))}
      </ul>
      <p style={{ ...statMutedStyle, margin: 0 }}>{AUTO_CHECK_NOTE}</p>
    </div>
  );
}
