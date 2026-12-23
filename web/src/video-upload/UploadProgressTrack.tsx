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
    width: '100%',
    background: 'var(--terracotta)',
    // Заполнение — масштабом, а не шириной: браузер в это время занят
    // перекодированием, а width пересчитывает раскладку на каждом кадре.
    transform: `scaleX(${percent / 100})`,
    transformOrigin: 'left',
    // linear — это прогресс. Глушится глобальным правилом
    // prefers-reduced-motion (index.css).
    transition: 'transform 0.4s linear',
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
