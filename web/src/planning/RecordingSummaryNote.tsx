// Число раздела «Занятия»: сколько занятий прошло, у скольких есть запись и сколько раз
// записи запускали (ADR-0025, ADR-0206). Строка с акцентом `**…**`, поэтому через
// RichText. Пока число не пришло или не загрузилось — строки нет: сбой этого числа не
// должен ломать экран баннером (useLessonRecordingSummary.ts).
import type { CSSProperties } from 'react';
import { formatRecordingSummary, type LessonRecordingSummaryDto } from '@xuanxue/shared';
import { RichText } from '../components/RichText';
import { formatPlaybackSummary } from './playbackSummaryText';
import { formatUploadsSummary } from './uploadsSummaryText';

interface RecordingSummaryNoteProps {
  summary: LessonRecordingSummaryDto | null;
  style: CSSProperties;
}

/** Три фразы одной строкой: занятия и записи, запуски, загрузки файлом. */
export function recordingSummaryText(summary: LessonRecordingSummaryDto): string {
  return [
    formatRecordingSummary(summary),
    formatPlaybackSummary(summary),
    formatUploadsSummary(summary),
  ]
    .filter(Boolean)
    .join(' ');
}

export function RecordingSummaryNote({ summary, style }: RecordingSummaryNoteProps) {
  if (!summary) return null;
  return (
    <p style={style}>
      <RichText text={recordingSummaryText(summary)} />
    </p>
  );
}
