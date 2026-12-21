// Значки панели плеера (ADR-0208): инлайновые SVG, чтобы не тянуть набор
// значков ради семи рисунков. Подпись кнопке даёт aria-label, сам значок
// скрыт от скринридера.
import type { ReactNode } from 'react';

interface IconProps {
  size?: number;
}

function Icon({ size = 28, children }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

export function PlayIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path
        d="M8 5.5v13a1 1 0 0 0 1.5.86l10.6-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z"
        fill="currentColor"
      />
    </Icon>
  );
}

export function PauseIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="6" y="5" width="4" height="14" rx="1.2" fill="currentColor" />
      <rect x="14" y="5" width="4" height="14" rx="1.2" fill="currentColor" />
    </Icon>
  );
}

const ARROW = {
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
} as const;

export function ReplayIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" {...ARROW} />
      <path d="M4.5 4.5v4h4" {...ARROW} strokeLinejoin="round" />
    </Icon>
  );
}

// Стрелка по кругу и «10» внутри: назад и вперёд зеркальны.
function Skip({ isBack, ...props }: IconProps & { isBack: boolean }) {
  const transform = isBack ? undefined : 'matrix(-1 0 0 1 24 0)';
  return (
    <Icon {...props}>
      <g transform={transform}>
        <path d="M5 12a7 7 0 1 0 2.1-5" {...ARROW} />
        <path d="M5 4v4h4" {...ARROW} strokeLinejoin="round" />
      </g>
      <text
        x="12"
        y="15.4"
        textAnchor="middle"
        fontSize="9.5"
        fontWeight="700"
        fill="currentColor"
        fontFamily="var(--font-text)"
      >
        10
      </text>
    </Icon>
  );
}

export function SkipBackIcon(props: IconProps) {
  return <Skip isBack {...props} />;
}

export function SkipForwardIcon(props: IconProps) {
  return <Skip isBack={false} {...props} />;
}

export function FullscreenIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path
        d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"
        {...ARROW}
        strokeLinejoin="round"
      />
    </Icon>
  );
}

export function FullscreenExitIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path
        d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"
        {...ARROW}
        strokeLinejoin="round"
      />
    </Icon>
  );
}
