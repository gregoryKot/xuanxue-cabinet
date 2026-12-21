import { describe, expect, it } from 'vitest';
import { formatClock, formatDurationWords, formatSliderText } from './playerTime';

describe('formatDurationWords', () => {
  it.each([
    [0, 'меньше минуты'],
    [59, 'меньше минуты'],
    [60, '1 минута'],
    [120, '2 минуты'],
    [3480, '58 минут'],
    [11 * 60, '11 минут'],
    [21 * 60, '21 минута'],
    [3600, '1 час'],
    [7200, '2 часа'],
    [5 * 3600, '5 часов'],
    [4320, '1 час 12 минут'],
    [3600 + 21 * 60, '1 час 21 минута'],
    [3599, '1 час'],
  ])('%i с → «%s»', (seconds, expected) => {
    expect(formatDurationWords(seconds)).toBe(expected);
  });

  it('неизвестная длительность — без подписи', () => {
    expect(formatDurationWords(Number.NaN)).toBeNull();
    expect(formatDurationWords(-5)).toBeNull();
    expect(formatDurationWords(Number.POSITIVE_INFINITY)).toBeNull();
  });
});

describe('formatClock', () => {
  it.each([
    [0, '0:00'],
    [9, '0:09'],
    [1390, '23:10'],
    [3600, '1:00:00'],
    [3727, '1:02:07'],
    [59.9, '0:59'],
  ])('%f с → «%s»', (seconds, expected) => {
    expect(formatClock(seconds)).toBe(expected);
  });

  it('мусор на входе — «0:00»', () => {
    expect(formatClock(Number.NaN)).toBe('0:00');
    expect(formatClock(-3)).toBe('0:00');
  });
});

describe('formatSliderText', () => {
  it('«23 минуты 10 секунд из 58 минут»', () => {
    expect(formatSliderText(1390, 3480)).toBe('23 минуты 10 секунд из 58 минут');
  });

  it('склонения: 1, 2, 5, 11, 21, 22 минуты и секунды', () => {
    expect(formatSliderText(61, 3600)).toBe('1 минута 1 секунда из 1 часа');
    expect(formatSliderText(122, 3600)).toBe('2 минуты 2 секунды из 1 часа');
    expect(formatSliderText(305, 3600)).toBe('5 минут 5 секунд из 1 часа');
    expect(formatSliderText(671, 7200)).toBe('11 минут 11 секунд из 2 часов');
    expect(formatSliderText(1281, 18000)).toBe('21 минута 21 секунда из 5 часов');
    expect(formatSliderText(1342, 3600)).toBe('22 минуты 22 секунды из 1 часа');
  });

  it('часы: «1 час 2 минуты 7 секунд из 1 часа 28 минут»', () => {
    expect(formatSliderText(3727, 5280)).toBe(
      '1 час 2 минуты 7 секунд из 1 часа 28 минут',
    );
  });

  it('ровные минуты без «0 секунд», начало — «0 секунд»', () => {
    expect(formatSliderText(1380, 3480)).toBe('23 минуты из 58 минут');
    expect(formatSliderText(0, 3480)).toBe('0 секунд из 58 минут');
  });

  it('после «из» — родительный падеж: «из 1 минуты», «из 2 минут»', () => {
    expect(formatSliderText(10, 60)).toBe('10 секунд из 1 минуты');
    expect(formatSliderText(10, 120)).toBe('10 секунд из 2 минут');
  });

  it('запись короче минуты считается секундами', () => {
    expect(formatSliderText(10, 45)).toBe('10 секунд из 45 секунд');
  });

  it('место ещё неизвестно (NaN) — «0 секунд»', () => {
    expect(formatSliderText(Number.NaN, 3480)).toBe('0 секунд из 58 минут');
  });

  it('длительность неизвестна — только место', () => {
    expect(formatSliderText(65, Number.NaN)).toBe('1 минута 5 секунд');
    expect(formatSliderText(65, 0)).toBe('1 минута 5 секунд');
  });
});
