import { describe, expect, it } from 'vitest';
import { formatShareViews } from './share-views';

describe('formatShareViews', () => {
  it('пустая база и ноль — «пока не смотрели»', () => {
    expect(formatShareViews(undefined)).toBe('По ссылке пока не смотрели');
    expect(formatShareViews(0)).toBe('По ссылке пока не смотрели');
  });

  it.each([NaN, -3, 1.5])('мусор %s — тоже «пока не смотрели», не «NaN раз»', (views) => {
    expect(formatShareViews(views)).toBe('По ссылке пока не смотрели');
  });

  it.each([
    [1, 'По ссылке смотрели 1 раз'],
    [2, 'По ссылке смотрели 2 раза'],
    [5, 'По ссылке смотрели 5 раз'],
    [11, 'По ссылке смотрели 11 раз'],
    [22, 'По ссылке смотрели 22 раза'],
    [111, 'По ссылке смотрели 111 раз'],
  ])('%d → «%s»', (views, text) => {
    expect(formatShareViews(views)).toBe(text);
  });
});
