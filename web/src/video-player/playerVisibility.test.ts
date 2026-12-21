import { describe, expect, it } from 'vitest';
import { isChromeVisible, type VisibilityInput } from './playerVisibility';

const PLAYING_IDLE: VisibilityInput = {
  isPlaying: true,
  isWaiting: false,
  isEnded: false,
  hasFocus: false,
  isAwake: false,
  isDismissed: false,
};
const PAUSED: VisibilityInput = { ...PLAYING_IDLE, isPlaying: false };

describe('isChromeVisible', () => {
  it('игра идёт, никто не трогал дольше 3 секунд — панель спрятана', () => {
    expect(isChromeVisible(PLAYING_IDLE)).toBe(false);
  });

  it.each([
    ['недавнее касание', { isAwake: true }],
    ['фокус внутри панели', { hasFocus: true }],
    ['видео ждёт данные', { isWaiting: true }],
    ['конец записи', { isPlaying: false, isEnded: true }],
  ])('%s — панель видна', (_name, patch) => {
    expect(isChromeVisible({ ...PLAYING_IDLE, ...patch })).toBe(true);
  });

  it('на паузе панель видна без срока', () => {
    expect(isChromeVisible(PAUSED)).toBe(true);
  });

  it('на паузе тап по видео прячет панель, фокус и конец записи возвращают', () => {
    const dismissed = { ...PAUSED, isDismissed: true };

    expect(isChromeVisible(dismissed)).toBe(false);
    expect(isChromeVisible({ ...dismissed, hasFocus: true })).toBe(true);
    expect(isChromeVisible({ ...dismissed, isWaiting: true })).toBe(true);
    expect(isChromeVisible({ ...dismissed, isEnded: true })).toBe(true);
  });
});
