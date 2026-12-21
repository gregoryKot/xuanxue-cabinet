// Голая полоса прогресса загрузки (ADR-0165): дорожка, заливка и aria — в одном месте
// для полосы под формой (UploadProgressBar) и тонкой полосы плашки (UploadBanner).
// Высоту, фон и скругление дорожки задаёт вызывающий.
import type { CSSProperties } from 'react';

interface UploadProgressTrackProps {
  label: string;
  /** Целый процент 0..100. */
  percent: number;
  valueText: string;
  style: CSSProperties;
}

export function UploadProgressTrack({
  label,
  percent,
  valueText,
  style,
}: UploadProgressTrackProps) {
  const fillStyle: CSSProperties = {
    height: '100%',
    width: `${percent}%`,
    background: 'var(--terracotta)',
    // Глушится глобальным правилом prefers-reduced-motion (index.css).
    transition: 'width 0.4s linear',
  };
  return (
    <div
      role="progressbar"
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuetext={valueText}
      aria-label={label}
      style={style}
    >
      <div style={fillStyle} />
    </div>
  );
}
