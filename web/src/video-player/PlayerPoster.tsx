// Кадр на тёмной сцене и одна кнопка «Смотреть» до запуска записи (ADR-0208).
// Стили — классы `xuanxue-player-*` в index.css: фокусу кнопки нужен
// псевдокласс, инлайном его не задать.
import { formatClock, formatDurationWords } from './playerTime';
import type { PlayerStatus } from './playerStatus';

export const PLAY_LABEL = 'Смотреть запись';
export const LOADING_TEXT = 'Загружаем…';
export const RESUME_PREFIX = 'Продолжить с';
export const RESTART_FROM_START = 'С начала';

interface PlayerPosterProps {
  status: PlayerStatus;
  /** Адрес кадра; `null` — нейтральная тёмная сцена. */
  posterUrl: string | null;
  /** Длительность записи, если сервер её знает. */
  durationSeconds?: number;
  /** Место, на котором человек остановился в прошлый раз (playbackMemory.ts):
   * есть — вместо одной кнопки две, «Продолжить с 23:10» и «С начала». */
  resumeAt?: number | null;
  onPress: () => void;
  onResume?: () => void;
  onRestart?: () => void;
  onPosterLoad: () => void;
  onPosterError: () => void;
}

function PlayIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        d="M8 5.5v13a1 1 0 0 0 1.5.86l10.6-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function PlayerPoster({
  status,
  posterUrl,
  durationSeconds,
  resumeAt = null,
  onPress,
  onResume,
  onRestart,
  onPosterLoad,
  onPosterError,
}: PlayerPosterProps) {
  const isStarting = status === 'starting';
  const duration =
    durationSeconds === undefined ? null : formatDurationWords(durationSeconds);
  const resumeLabel = `${RESUME_PREFIX} ${formatClock(resumeAt ?? 0)}`;
  return (
    <div className="xuanxue-player-stage">
      {posterUrl && (
        <img
          className="xuanxue-player-frame"
          src={posterUrl}
          alt=""
          onLoad={onPosterLoad}
          onError={onPosterError}
        />
      )}
      {duration && <span className="xuanxue-player-duration">{duration}</span>}
      {resumeAt === null ? (
        <button
          type="button"
          className="xuanxue-player-play"
          aria-label={PLAY_LABEL}
          aria-busy={isStarting}
          onClick={onPress}
        >
          {isStarting ? (
            <span className="xuanxue-player-spin" aria-hidden="true" />
          ) : (
            <PlayIcon />
          )}
        </button>
      ) : (
        // Кнопки остаются в дереве и при запуске: нажатая держит фокус, а
        // useCoverStart переведёт его на видео. Повторное нажатие гасит press().
        <div className="xuanxue-player-choice" data-starting={isStarting}>
          <button
            type="button"
            className="xuanxue-player-resume"
            aria-label={resumeLabel}
            aria-busy={isStarting}
            onClick={isStarting ? undefined : onResume}
          >
            {isStarting ? (
              <span className="xuanxue-player-spin" aria-hidden="true" />
            ) : (
              resumeLabel
            )}
          </button>
          <button
            type="button"
            className="xuanxue-player-restart"
            onClick={isStarting ? undefined : onRestart}
          >
            {RESTART_FROM_START}
          </button>
        </div>
      )}
      {isStarting && (
        <span className="xuanxue-player-hint" data-pair={resumeAt !== null} role="status">
          {LOADING_TEXT}
        </span>
      )}
    </div>
  );
}
