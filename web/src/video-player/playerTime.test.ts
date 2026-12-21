import { describe, expect, it } from 'vitest';
import { formatClock, formatDurationWords } from './playerTime';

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
