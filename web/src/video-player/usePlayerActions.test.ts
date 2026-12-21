import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { stubVideo } from '../test-support/fakeVideoElement';
import { clampSeek, usePlayerActions } from './usePlayerActions';

describe('clampSeek', () => {
  it('держит время внутри записи', () => {
    expect(clampSeek(-5, 100)).toBe(0);
    expect(clampSeek(120, 100)).toBe(100);
    expect(clampSeek(40, 100)).toBe(40);
  });

  it('длительность неизвестна (NaN, Infinity) — только не меньше нуля', () => {
    expect(clampSeek(-1, Number.NaN)).toBe(0);
    expect(clampSeek(500, Number.NaN)).toBe(500);
    expect(clampSeek(500, Number.POSITIVE_INFINITY)).toBe(500);
  });
});

describe('usePlayerActions без элемента', () => {
  it('ничего не делает и не падает', () => {
    const ref = { current: null };
    const { result } = renderHook(() => usePlayerActions(ref));

    expect(() => {
      result.current.seekTo(10);
      result.current.seekBy(10);
      result.current.togglePlay();
    }).not.toThrow();
  });
});

describe('usePlayerActions: отказ play()', () => {
  it('молчит: обрыв или перезагрузка не роняют страницу', async () => {
    const video = document.createElement('video');
    stubVideo(video);
    const play = vi.fn(() => Promise.reject(new Error('AbortError')));
    video.play = play;
    const { result } = renderHook(() => usePlayerActions({ current: video }));

    result.current.togglePlay();
    await Promise.resolve();

    expect(play).toHaveBeenCalledTimes(1);
  });
});
