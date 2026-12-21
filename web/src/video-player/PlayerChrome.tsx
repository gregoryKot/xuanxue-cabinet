// Свои кнопки поверх нативного `<video>` (ADR-0208, шаг 13): «−10 с / пуск /
// +10 с» крупно по центру, время и «На весь экран» внизу. Грузится отдельным
// чанком (ChromeSlot.tsx); пока его нет или он упал, остаются нативные controls.
// Тап по самому видео только показывает и прячет панель, паузу не ставит:
// человек тянется к телефону издалека и промахивается.
import { useEffect, useState, type RefObject } from 'react';
import { LOADING_TEXT } from './PlayerPoster';
import {
  FullscreenExitIcon,
  FullscreenIcon,
  PauseIcon,
  PlayIcon,
  ReplayIcon,
  SkipBackIcon,
  SkipForwardIcon,
} from './playerIcons';
import { formatClock } from './playerTime';
import { ScrubBar } from './ScrubBar';
import { SKIP_SECONDS, usePlayerActions } from './usePlayerActions';
import { useChromeVisibility } from './useChromeVisibility';
import { useFullscreen } from './useFullscreen';
import { usePlayerState } from './usePlayerState';
import { SLOW_TEXT, useStallLevel } from './useStallLevel';

export const BACK_LABEL = `Назад на ${SKIP_SECONDS} секунд`;
export const FORWARD_LABEL = `Вперёд на ${SKIP_SECONDS} секунд`;
export const PAUSE_LABEL = 'Пауза';
export const RESUME_LABEL = 'Смотреть';
export const RESTART_LABEL = 'Смотреть сначала';
export const FULLSCREEN_LABEL = 'На весь экран';
export const FULLSCREEN_EXIT_LABEL = 'Свернуть';
const UNKNOWN_DURATION = '—';

interface PlayerChromeProps {
  videoRef: RefObject<HTMLVideoElement | null>;
  containerRef: RefObject<HTMLElement | null>;
  /** Панель смонтирована (true) или ушла (false): пока она есть, нативные
   * controls сняты, иначе на Android кнопки двоились бы. */
  onReady: (isReady: boolean) => void;
}

const STALL_TEXT = { none: '', loading: LOADING_TEXT, slow: SLOW_TEXT } as const;

export default function PlayerChrome({
  videoRef,
  containerRef,
  onReady,
}: PlayerChromeProps) {
  const state = usePlayerState(videoRef);
  const actions = usePlayerActions(videoRef);
  const fullscreen = useFullscreen(containerRef, videoRef);
  const [isHolding, setHolding] = useState(false);
  const visibility = useChromeVisibility({
    isPlaying: state.isPlaying,
    isWaiting: state.isWaiting,
    isEnded: state.isEnded,
    isHolding,
  });
  const stall = useStallLevel(state.isWaiting);
  useEffect(() => {
    onReady(true);
    return () => onReady(false);
  }, [onReady]);

  const playLabel = state.isEnded
    ? RESTART_LABEL
    : state.isPlaying
      ? PAUSE_LABEL
      : RESUME_LABEL;
  const total = Number.isFinite(state.duration)
    ? formatClock(state.duration)
    : UNKNOWN_DURATION;

  return (
    <div
      className="xuanxue-player-chrome"
      data-visible={visibility.isVisible}
      {...visibility.handlers}
    >
      <button
        type="button"
        className="xuanxue-player-surface"
        tabIndex={-1}
        aria-hidden="true"
        // Нажатие по видео не берёт фокус: иначе он остался бы внутри панели.
        onMouseDown={(event) => event.preventDefault()}
        onClick={visibility.toggle}
      />
      <div className="xuanxue-player-controls" onPointerDown={visibility.wake}>
        <div className="xuanxue-player-centre">
          <button
            type="button"
            className="xuanxue-player-skip"
            aria-label={BACK_LABEL}
            onClick={() => actions.seekBy(-SKIP_SECONDS)}
          >
            <SkipBackIcon size={40} />
          </button>
          <button
            type="button"
            className="xuanxue-player-play"
            aria-label={playLabel}
            onClick={actions.togglePlay}
          >
            {state.isEnded ? (
              <ReplayIcon size={36} />
            ) : state.isPlaying ? (
              <PauseIcon size={36} />
            ) : (
              <PlayIcon size={36} />
            )}
          </button>
          <button
            type="button"
            className="xuanxue-player-skip"
            aria-label={FORWARD_LABEL}
            onClick={() => actions.seekBy(SKIP_SECONDS)}
          >
            <SkipForwardIcon size={40} />
          </button>
        </div>
        <div className="xuanxue-player-bottom">
          <ScrubBar
            currentTime={state.currentTime}
            duration={state.duration}
            bufferedEnd={state.bufferedEnd}
            onSeek={actions.seekTo}
            onHold={setHolding}
          />
          <div className="xuanxue-player-row">
            <span className="xuanxue-player-clock">
              {formatClock(state.currentTime)} / {total}
            </span>
            {fullscreen.isAvailable && (
              <button
                type="button"
                className="xuanxue-player-small"
                aria-label={
                  fullscreen.isActive ? FULLSCREEN_EXIT_LABEL : FULLSCREEN_LABEL
                }
                onClick={fullscreen.toggle}
              >
                {fullscreen.isActive ? <FullscreenExitIcon /> : <FullscreenIcon />}
              </button>
            )}
          </div>
        </div>
      </div>
      <span role="status" className="xuanxue-player-note" data-empty={stall === 'none'}>
        {STALL_TEXT[stall]}
      </span>
    </div>
  );
}
