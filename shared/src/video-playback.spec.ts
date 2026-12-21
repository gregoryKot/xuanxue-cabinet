// Юнит-тест чистой логики счётчиков воспроизведения (ADR-0205): границы и разбор тела запроса.
import { describe, expect, it } from 'vitest';
import {
  clampFirstFrameMs,
  PLAYBACK_FIRST_FRAME_MAX_MS,
  toVideoPlaybackEvent,
} from './video-playback';

describe('clampFirstFrameMs', () => {
  it.each([
    [-5, 0],
    [0, 0],
    [1234.6, 1235],
    [PLAYBACK_FIRST_FRAME_MAX_MS, PLAYBACK_FIRST_FRAME_MAX_MS],
    [PLAYBACK_FIRST_FRAME_MAX_MS + 1, PLAYBACK_FIRST_FRAME_MAX_MS],
    [9_999_999, PLAYBACK_FIRST_FRAME_MAX_MS],
  ])('%d мс → %d', (input, expected) => {
    expect(clampFirstFrameMs(input)).toBe(expected);
  });
});

describe('toVideoPlaybackEvent', () => {
  it('запуск несёт обрезанное время, сбой — ничего', () => {
    expect(toVideoPlaybackEvent({ kind: 'started', firstFrameMs: 500_000 })).toEqual({
      kind: 'started',
      firstFrameMs: PLAYBACK_FIRST_FRAME_MAX_MS,
    });
    expect(toVideoPlaybackEvent({ kind: 'failed', firstFrameMs: 7 })).toEqual({
      kind: 'failed',
    });
  });

  it('запуск без времени — не событие', () => {
    expect(toVideoPlaybackEvent({ kind: 'started' })).toBeNull();
  });
});
