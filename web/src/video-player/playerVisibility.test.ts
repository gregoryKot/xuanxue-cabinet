import { describe, expect, it } from 'vitest';
import { isChromeVisible, type VisibilityInput } from './playerVisibility';

const PLAYING_IDLE: VisibilityInput = {
  isPlaying: true,
  isWaiting: false,
  hasFocus: false,
  isHovered: false,
  isAwake: false,
};

describe('isChromeVisible', () => {
  it('игра идёт, никто не трогал дольше 3 секунд — панель спрятана', () => {
    expect(isChromeVisible(PLAYING_IDLE)).toBe(false);
  });

  it.each([
    ['недавнее касание', { isAwake: true }],
    ['фокус внутри панели', { hasFocus: true }],
    ['мышь над плеером', { isHovered: true }],
    ['видео ждёт данные', { isWaiting: true }],
    ['пауза или конец записи', { isPlaying: false }],
  ])('%s — панель видна', (_name, patch) => {
    expect(isChromeVisible({ ...PLAYING_IDLE, ...patch })).toBe(true);
  });
});
