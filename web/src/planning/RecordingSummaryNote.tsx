// Число раздела «Занятия»: сколько занятий прошло, у скольких есть запись и сколько раз
// записи запускали (ADR-0025, ADR-0206). Строка с акцентом `**…**`, поэтому через
// RichText. Пока число не пришло или не загрузилось — строки нет: сбой этого числа не
// должен ломать экран баннером (useLessonRecordingSummary.ts).
import type { CSSProperties } from 'react';
import { formatRecordingSummary, type LessonRecordingSummaryDto } from '@xuanxue/shared';
import { RichText } from '../components/RichText';
import { SkeletonShape } from '../components/Skeleton';
import { formatPlaybackSummary } from './playbackSummaryText';
import { formatUploadsSummary } from './uploadsSummaryText';

interface RecordingSummaryNoteProps {
  summary: LessonRecordingSummaryDto | null;
  loading: boolean;
  style: CSSProperties;
}

// Три фразы в колонке шапки занимают обычно три строки — столько и держим,
// пока число грузится, иначе «Сегодня» уезжает вниз после ответа.
const SKELETON_LINES = 3;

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

export function RecordingSummaryNote({
  summary,
  loading,
  style,
}: RecordingSummaryNoteProps) {
  if (loading) {
    return (
      <SkeletonShape radius={6}>
        <p style={style}>
          {Array.from({ length: SKELETON_LINES }, (_, i) => (
            <span key={i} style={{ display: 'block' }}>
              {'\u00a0'}
            </span>
          ))}
        </p>
      </SkeletonShape>
    );
  }
  if (!summary) return null;
  return (
    <p style={style}>
      <RichText text={recordingSummaryText(summary)} />
    </p>
  );
}
