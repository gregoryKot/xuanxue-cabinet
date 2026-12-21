// Подделка состояния `<video>` для тестов плеера: jsdom не играет видео, а
// paused/currentTime/duration/buffered у него либо константы, либо не
// изменяются. Свойства задаются заново на каждом элементе, события шлёт
// `emitVideo` — так тест проверяет подписку плеера, а не мок.
import { act } from '@testing-library/react';

export interface FakeVideoState {
  paused: boolean;
  ended: boolean;
  currentTime: number;
  duration: number;
  /** Конец единственного загруженного отрезка от нуля; 0 — ничего не загружено. */
  bufferedEnd: number;
}

export function stubVideo(
  video: HTMLVideoElement,
  initial: Partial<FakeVideoState> = {},
): FakeVideoState {
  const state: FakeVideoState = {
    paused: true,
    ended: false,
    currentTime: 0,
    duration: Number.NaN,
    bufferedEnd: 0,
    ...initial,
  };
  for (const key of ['paused', 'ended', 'currentTime', 'duration'] as const) {
    Object.defineProperty(video, key, {
      configurable: true,
      get: () => state[key],
      set: (value: never) => {
        state[key] = value;
      },
    });
  }
  Object.defineProperty(video, 'buffered', {
    configurable: true,
    get: () => ({
      length: state.bufferedEnd > 0 ? 1 : 0,
      start: () => 0,
      end: () => state.bufferedEnd,
    }),
  });
  video.play = () => {
    state.paused = false;
    return Promise.resolve();
  };
  video.pause = () => {
    state.paused = true;
  };
  return state;
}

export function emitVideo(video: HTMLVideoElement, type: string): void {
  act(() => {
    video.dispatchEvent(new Event(type));
  });
}
