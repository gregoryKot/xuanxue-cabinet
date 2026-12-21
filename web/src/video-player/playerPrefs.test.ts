import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_PREFS,
  PLAYBACK_RATES,
  formatRate,
  nextRate,
  parsePrefs,
  readRawPrefs,
  subscribePrefs,
  updatePrefs,
} from './playerPrefs';

afterEach(() => vi.restoreAllMocks());

describe('nextRate', () => {
  it('цикл: 1× → 0,75× → 0,5× → 1,25× → 1,5× → 1×', () => {
    const seen = [1];
    for (let i = 0; i < PLAYBACK_RATES.length; i += 1) {
      seen.push(nextRate(seen[seen.length - 1] ?? 1));
    }

    expect(seen).toEqual([1, 0.75, 0.5, 1.25, 1.5, 1]);
  });

  it('неизвестная скорость сводится к 1×', () => {
    expect(nextRate(3)).toBe(1);
  });
});

describe('formatRate', () => {
  it.each([
    [1, '1×'],
    [0.75, '0,75×'],
    [0.5, '0,5×'],
    [1.25, '1,25×'],
    [1.5, '1,5×'],
  ])('%s → %s', (rate, text) => {
    expect(formatRate(rate)).toBe(text);
  });
});

describe('parsePrefs', () => {
  it('нет записи, битый JSON и не объект — настройки по умолчанию', () => {
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(parsePrefs('{не json')).toEqual(DEFAULT_PREFS);
    expect(parsePrefs('7')).toEqual(DEFAULT_PREFS);
  });

  it('чужое значение скорости и не булевы флаги отбрасываются по полю', () => {
    const raw = JSON.stringify({ rate: 9, isMirrored: 'yes', hasSeenMirrorHint: true });

    expect(parsePrefs(raw)).toEqual({
      rate: 1,
      isMirrored: false,
      hasSeenMirrorHint: true,
    });
  });
});

describe('updatePrefs', () => {
  it('сохранил → прочитал; правка одного поля не трогает остальные', () => {
    updatePrefs({ rate: 0.75 });
    updatePrefs({ isMirrored: true });

    expect(parsePrefs(readRawPrefs())).toEqual({
      rate: 0.75,
      isMirrored: true,
      hasSeenMirrorHint: false,
    });
  });

  it('подписчики узнают о правке и о событии storage; отписка работает', () => {
    const listener = vi.fn();
    const unsubscribe = subscribePrefs(listener);

    updatePrefs({ rate: 0.5 });
    window.dispatchEvent(new Event('storage'));
    unsubscribe();
    updatePrefs({ rate: 1 });

    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('хранилище недоступно — настройка держится в памяти до перезагрузки', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });

    updatePrefs({ rate: 1.25 });

    expect(parsePrefs(readRawPrefs()).rate).toBe(1.25);
  });

  it('хранилище не принимает запись, но читается — новое значение всё равно видно', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });

    try {
      updatePrefs({ rate: 0.75, isMirrored: true });
      const prefs = parsePrefs(readRawPrefs());

      expect(prefs.rate).toBe(0.75);
      expect(prefs.isMirrored).toBe(true);
    } finally {
      vi.restoreAllMocks();
      // удачная запись снимает копию в памяти, чтобы она не текла в другие тесты
      updatePrefs(DEFAULT_PREFS);
    }
    expect(parsePrefs(readRawPrefs())).toEqual(DEFAULT_PREFS);
  });
});
