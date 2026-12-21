// Полоса прогресса загрузки видео (ADR-0165): плавная, с подписью и текстом для
// скринридера. Одна на сжатие и на отправку — вёрстка полосы не живёт в двух
// местах. Подпись приходит готовой строкой с `**` (uploadProgressText.ts), а
// для `aria-valuetext` из неё убраны звёздочки. Скринридер слышит не каждый
// процент, а четверти: одна область `aria-live="polite"`, её текст меняется
// только на 25, 50 и 75 % (progressAnnouncement).
import type { CSSProperties } from 'react';
import { RichText } from '../components/RichText';
import { plainProgressText, progressAnnouncement } from './uploadProgressText';

const progressTrackStyle: CSSProperties = {
  height: 8,
  borderRadius: 4,
  background: 'var(--panel)',
  overflow: 'hidden',
};
const progressTextStyle: CSSProperties = {
  margin: 0,
  fontSize: 13,
  color: 'var(--ink-soft)',
};

interface UploadProgressBarProps {
  label: string;
  /** Целый процент 0..100. */
  percent: number;
  /** Подпись под полосой, с `**` для акцентов. */
  text: string;
  /** Наибольший процент за загрузку (state.peakPercent): по нему объявляются
   * четверти. `undefined` — не объявлять (сжатие короткое). */
  announcedPercent?: number;
}

export function UploadProgressBar({
  label,
  percent,
  text,
  announcedPercent,
}: UploadProgressBarProps) {
  const fillStyle: CSSProperties = {
    height: '100%',
    width: `${percent}%`,
    background: 'var(--terracotta)',
    // Глушится глобальным правилом prefers-reduced-motion (index.css).
    transition: 'width 0.4s linear',
  };
  return (
    <>
      <div
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuetext={plainProgressText(text)}
        aria-label={label}
        style={progressTrackStyle}
      >
        <div style={fillStyle} />
      </div>
      <p style={progressTextStyle}>
        <RichText text={text} />
      </p>
      {announcedPercent !== undefined && (
        <p className="xuanxue-sr-only" aria-live="polite">
          {progressAnnouncement(announcedPercent)}
        </p>
      )}
    </>
  );
}
