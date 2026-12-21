// Шкала перемотки (ADR-0208): дорожка 4 px (6 при касании), зона нажатия 44 px,
// три слоя — дорожка, загружено, просмотрено. Палец тащит бегунок и пузырь
// времени; видео перематывается ОДИН раз, по отпусканию: на медленной сети
// каждая перемотка — новый запрос к хранилищу, и десяток запросов за один
// взмах только задержал бы кадр. Тап по дорожке — та же перемотка по отпусканию.
import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import { formatClock, formatSliderText } from './playerTime';
import { fractionOf, isSeekable, timeForKey, timeFromPointer } from './scrubMath';

export const SCRUB_LABEL = 'Перемотка';

interface ScrubBarProps {
  currentTime: number;
  duration: number;
  bufferedEnd: number;
  onSeek: (time: number) => void;
  /** Палец на шкале: панель не прячется, пока человек тянет. */
  onHold: (isHolding: boolean) => void;
}

function pointerTime(event: PointerEvent<HTMLElement>, duration: number): number {
  return timeFromPointer(
    event.clientX,
    event.currentTarget.getBoundingClientRect(),
    duration,
  );
}

export function ScrubBar({
  currentTime,
  duration,
  bufferedEnd,
  onSeek,
  onHold,
}: ScrubBarProps) {
  const [dragTime, setDragTime] = useState<number | null>(null);
  // Между отпусканием и первым событием плеера currentTime ещё старый: без
  // этого бегунок отскакивал бы назад и возвращался. Запись теряет силу, как
  // только время сдвинулось.
  const [settled, setSettled] = useState<{ from: number; time: number } | null>(null);
  const resting = settled && settled.from === currentTime ? settled.time : currentTime;
  const shown = dragTime ?? resting;
  const position = `${fractionOf(shown, duration) * 100}%`;

  function endDrag(): void {
    setDragTime(null);
    onHold(false);
  }

  function handleDown(event: PointerEvent<HTMLElement>): void {
    // Правая кнопка открывает меню и не присылает pointerup: тянуть только левой.
    if (!event.isPrimary || event.button !== 0 || !isSeekable(duration)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragTime(pointerTime(event, duration));
    onHold(true);
  }

  function handleUp(event: PointerEvent<HTMLElement>): void {
    if (dragTime === null) return;
    const time = pointerTime(event, duration);
    setSettled({ from: currentTime, time });
    onSeek(time);
    endDrag();
  }

  function handleKey(event: KeyboardEvent<HTMLElement>): void {
    const time = timeForKey(event.key, currentTime, duration);
    if (time === null) return;
    event.preventDefault();
    onSeek(time);
  }

  return (
    <div
      className="xuanxue-player-scrub"
      role="slider"
      tabIndex={0}
      aria-label={SCRUB_LABEL}
      aria-valuemin={0}
      aria-valuemax={isSeekable(duration) ? Math.floor(duration) : 0}
      aria-valuenow={Math.floor(currentTime)}
      aria-valuetext={formatSliderText(currentTime, duration)}
      data-dragging={dragTime !== null}
      onPointerDown={handleDown}
      onPointerMove={(event) =>
        dragTime !== null && setDragTime(pointerTime(event, duration))
      }
      onPointerUp={handleUp}
      onPointerCancel={endDrag}
      onLostPointerCapture={endDrag}
      onKeyDown={handleKey}
    >
      <div className="xuanxue-player-track">
        <div
          className="xuanxue-player-loaded"
          style={{ width: `${fractionOf(bufferedEnd, duration) * 100}%` }}
        />
        <div className="xuanxue-player-played" style={{ width: position }} />
      </div>
      <div className="xuanxue-player-thumb" style={{ left: position }} />
      {dragTime !== null && (
        // Пузырь не выходит за края плеера, даже когда палец у самого края.
        <div
          className="xuanxue-player-bubble"
          style={{ left: `clamp(44px, ${position}, calc(100% - 44px))` }}
        >
          {formatClock(dragTime)}
        </div>
      )}
    </div>
  );
}
