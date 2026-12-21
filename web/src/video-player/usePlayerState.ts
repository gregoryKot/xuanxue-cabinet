// Состояние `<video>` для панели (ADR-0208): подписка на события элемента, без
// опроса таймером. `timeupdate` приходит около четырёх раз в секунду — этого
// хватает шкале и времени, а пауза и ожидание данных приходят своими событиями.
import { useEffect, useState, type RefObject } from 'react';

export interface PlayerState {
  isPlaying: boolean;
  /** Игра идёт, но данных нет: `waiting` пришло, `playing` ещё нет. */
  isWaiting: boolean;
  isEnded: boolean;
  currentTime: number;
  /** NaN, пока метаданные не пришли. */
  duration: number;
  /** Конец загруженного отрезка, в котором стоит текущее место, секунды. */
  bufferedEnd: number;
}

const INITIAL: PlayerState = {
  isPlaying: false,
  isWaiting: false,
  isEnded: false,
  currentTime: 0,
  duration: Number.NaN,
  bufferedEnd: 0,
};

const SYNC_EVENTS = [
  'play',
  'pause',
  'timeupdate',
  'durationchange',
  'progress',
  'playing',
  'ended',
  'seeking',
  'seeked',
  'emptied',
  'canplay',
  'error',
] as const;
// Ожидание заканчивается любым из них: данные пришли, пауза или конец.
const WAITING_END_EVENTS = new Set(['playing', 'pause', 'ended', 'seeked']);
// Перезагрузка источника (`load()` из useVideoRecovery): по спецификации элемент
// на время обнуляет время и длительность и шлёт `emptied`. Пока новые данные
// не пришли, панель держит прошлое состояние, иначе она показала бы «0:00 / —»
// и «Смотреть», будто место потеряно. Заканчивается любым из них.
const RELOAD_END_EVENTS = new Set(['canplay', 'playing', 'seeked', 'error', 'ended']);

/** Конец загруженного отрезка, в котором лежит `time`; 0 — такого нет. */
export function readBufferedEnd(buffered: TimeRanges, time: number): number {
  for (let index = 0; index < buffered.length; index += 1) {
    if (time >= buffered.start(index) && time <= buffered.end(index)) {
      return buffered.end(index);
    }
  }
  return 0;
}

function read(video: HTMLVideoElement, isWaiting: boolean): PlayerState {
  return {
    isPlaying: !video.paused && !video.ended,
    isWaiting,
    isEnded: video.ended,
    currentTime: video.currentTime,
    duration: video.duration,
    bufferedEnd: readBufferedEnd(video.buffered, video.currentTime),
  };
}

export function usePlayerState(
  videoRef: RefObject<HTMLVideoElement | null>,
): PlayerState {
  const [state, setState] = useState(INITIAL);
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let isReloading = false;
    const sync = (event?: Event) => {
      const type = event?.type;
      setState((previous) => {
        // Перезагрузка начинается, только если метаданные уже были.
        if (type === 'emptied' && Number.isFinite(previous.duration)) {
          isReloading = true;
        }
        if (type && RELOAD_END_EVENTS.has(type)) isReloading = false;
        if (isReloading) return { ...previous, isWaiting: true };
        const isWaiting = type
          ? type === 'waiting' || (previous.isWaiting && !WAITING_END_EVENTS.has(type))
          : previous.isWaiting;
        return read(video, isWaiting);
      });
    };
    sync();
    const types = [...SYNC_EVENTS, 'waiting'];
    for (const type of types) video.addEventListener(type, sync);
    return () => {
      for (const type of types) video.removeEventListener(type, sync);
    };
  }, [videoRef]);
  return state;
}
