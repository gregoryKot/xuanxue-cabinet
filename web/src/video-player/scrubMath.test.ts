import { describe, expect, it } from 'vitest';
import {
  fractionOf,
  isSeekable,
  KEY_STEP_SECONDS,
  PAGE_STEP_SECONDS,
  timeForKey,
  timeFromPointer,
} from './scrubMath';

const RECT = { left: 16, width: 296 };

describe('isSeekable и fractionOf', () => {
  it('до метаданных (NaN, 0, бесконечность) шкала не двигается', () => {
    for (const duration of [Number.NaN, 0, Number.POSITIVE_INFINITY, -1]) {
      expect(isSeekable(duration)).toBe(false);
      expect(fractionOf(30, duration)).toBe(0);
    }
  });

  it('доля внутри 0…1, за границами зажимается', () => {
    expect(fractionOf(0, 3480)).toBe(0);
    expect(fractionOf(1740, 3480)).toBe(0.5);
    expect(fractionOf(4000, 3480)).toBe(1);
    expect(fractionOf(-5, 3480)).toBe(0);
  });
});

describe('timeFromPointer', () => {
  it('левый край — 0, правый — вся запись, середина — половина', () => {
    expect(timeFromPointer(16, RECT, 3480)).toBe(0);
    expect(timeFromPointer(164, RECT, 3480)).toBe(1740);
    expect(timeFromPointer(312, RECT, 3480)).toBe(3480);
  });

  it('палец за краями дорожки не выводит время за запись', () => {
    expect(timeFromPointer(-40, RECT, 3480)).toBe(0);
    expect(timeFromPointer(900, RECT, 3480)).toBe(3480);
  });

  it('длительность неизвестна или дорожка без ширины — 0', () => {
    expect(timeFromPointer(100, RECT, Number.NaN)).toBe(0);
    expect(timeFromPointer(100, { left: 0, width: 0 }, 3480)).toBe(0);
  });
});

describe('timeForKey', () => {
  it('стрелки двигают на 5 с, PageUp/PageDown на 60 с', () => {
    expect(timeForKey('ArrowRight', 100, 3480)).toBe(100 + KEY_STEP_SECONDS);
    expect(timeForKey('ArrowUp', 100, 3480)).toBe(100 + KEY_STEP_SECONDS);
    expect(timeForKey('ArrowLeft', 100, 3480)).toBe(100 - KEY_STEP_SECONDS);
    expect(timeForKey('ArrowDown', 100, 3480)).toBe(100 - KEY_STEP_SECONDS);
    expect(timeForKey('PageUp', 100, 3480)).toBe(100 + PAGE_STEP_SECONDS);
    expect(timeForKey('PageDown', 100, 3480)).toBe(100 - PAGE_STEP_SECONDS);
  });

  it('Home и End — начало и конец, шаги не выходят за границы', () => {
    expect(timeForKey('Home', 100, 3480)).toBe(0);
    expect(timeForKey('End', 100, 3480)).toBe(3480);
    expect(timeForKey('ArrowLeft', 2, 3480)).toBe(0);
    expect(timeForKey('PageUp', 3470, 3480)).toBe(3480);
  });

  it('чужие клавиши и неизвестная длительность — null (событие не гасим)', () => {
    expect(timeForKey('Tab', 100, 3480)).toBeNull();
    expect(timeForKey('a', 100, 3480)).toBeNull();
    expect(timeForKey('ArrowRight', 100, Number.NaN)).toBeNull();
    expect(timeForKey('Home', 100, Number.NaN)).toBeNull();
  });
});
