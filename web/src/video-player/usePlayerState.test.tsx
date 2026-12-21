import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { emitVideo, stubVideo } from '../test-support/fakeVideoElement';
import { readBufferedEnd, usePlayerState } from './usePlayerState';

function setup(initial: Parameters<typeof stubVideo>[1] = {}) {
  const video = document.createElement('video');
  const state = stubVideo(video, initial);
  const ref = { current: video };
  const hook = renderHook(() => usePlayerState(ref));
  return { video, state, hook };
}

describe('usePlayerState', () => {
  it('сразу читает состояние элемента: пауза, метаданных ещё нет', () => {
    const { hook } = setup();

    expect(hook.result.current).toEqual({
      isPlaying: false,
      isWaiting: false,
      isEnded: false,
      currentTime: 0,
      duration: Number.NaN,
      bufferedEnd: 0,
    });
  });

  it('play, timeupdate, durationchange и progress обновляют состояние', () => {
    const { video, state, hook } = setup();

    state.paused = false;
    emitVideo(video, 'play');
    state.duration = 3480;
    emitVideo(video, 'durationchange');
    state.currentTime = 1390;
    state.bufferedEnd = 1500;
    emitVideo(video, 'timeupdate');

    expect(hook.result.current).toMatchObject({
      isPlaying: true,
      duration: 3480,
      currentTime: 1390,
      bufferedEnd: 1500,
    });
  });

  it('waiting включает ожидание, playing выключает', () => {
    const { video, state, hook } = setup({ paused: false });

    emitVideo(video, 'waiting');
    expect(hook.result.current.isWaiting).toBe(true);
    emitVideo(video, 'progress');
    expect(hook.result.current.isWaiting).toBe(true);
    state.currentTime = 5;
    emitVideo(video, 'playing');

    expect(hook.result.current.isWaiting).toBe(false);
  });

  it.each(['pause', 'ended', 'seeked'])('%s снимает ожидание', (type) => {
    const { video, hook } = setup({ paused: false });
    emitVideo(video, 'waiting');

    emitVideo(video, type);

    expect(hook.result.current.isWaiting).toBe(false);
  });

  it('перезагрузка посреди просмотра держит прошлые место и длительность и показывает ожидание', () => {
    const { video, state, hook } = setup({ paused: false, duration: 3480 });
    state.currentTime = 1390;
    emitVideo(video, 'timeupdate');

    // load(): элемент обнуляется и встаёт на паузу, pause не приходит.
    state.currentTime = 0;
    state.duration = Number.NaN;
    state.paused = true;
    emitVideo(video, 'emptied');
    emitVideo(video, 'timeupdate');

    expect(hook.result.current).toMatchObject({
      isPlaying: true,
      isWaiting: true,
      currentTime: 1390,
      duration: 3480,
    });
    state.duration = 3480;
    emitVideo(video, 'loadedmetadata');
    state.currentTime = 1390;
    state.paused = false;
    emitVideo(video, 'seeked');
    emitVideo(video, 'playing');

    expect(hook.result.current).toMatchObject({
      isPlaying: true,
      isWaiting: false,
      currentTime: 1390,
      duration: 3480,
    });
  });

  it('emptied до метаданных (первая загрузка) ожидания не включает', () => {
    const { video, hook } = setup();

    emitVideo(video, 'emptied');

    expect(hook.result.current.isWaiting).toBe(false);
  });

  it('конец записи: не играет, isEnded', () => {
    const { video, state, hook } = setup({ paused: false, duration: 60 });

    state.ended = true;
    state.paused = true;
    emitVideo(video, 'ended');

    expect(hook.result.current).toMatchObject({ isPlaying: false, isEnded: true });
  });

  it('после размонтирования события не меняют состояние и не падают', () => {
    const { video, hook } = setup();
    hook.unmount();

    expect(() => emitVideo(video, 'play')).not.toThrow();
  });

  it('нет элемента — остаётся начальное состояние', () => {
    const ref = { current: null };
    const hook = renderHook(() => usePlayerState(ref));

    expect(hook.result.current.isPlaying).toBe(false);
  });
});

describe('readBufferedEnd', () => {
  function ranges(list: Array<[number, number]>): TimeRanges {
    return {
      length: list.length,
      start: (index: number) => list[index]?.[0] ?? 0,
      end: (index: number) => list[index]?.[1] ?? 0,
    };
  }

  it('берёт отрезок, в котором стоит текущее место', () => {
    expect(
      readBufferedEnd(
        ranges([
          [0, 30],
          [100, 160],
        ]),
        120,
      ),
    ).toBe(160);
  });

  it('место вне загруженных отрезков или пустой буфер — 0', () => {
    expect(readBufferedEnd(ranges([[0, 30]]), 50)).toBe(0);
    expect(readBufferedEnd(ranges([]), 0)).toBe(0);
  });
});
