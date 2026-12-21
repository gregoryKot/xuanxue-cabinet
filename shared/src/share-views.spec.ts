import { describe, expect, it } from 'vitest';
import { formatShareViews } from './share-views';

describe('formatShareViews', () => {
  it('пустая база и ноль — «пока не открывали»', () => {
    expect(formatShareViews(undefined)).toBe('По ссылке пока не открывали');
    expect(formatShareViews(0)).toBe('По ссылке пока не открывали');
  });

  it.each([
    [1, 'По ссылке открыли 1 раз'],
    [2, 'По ссылке открыли 2 раза'],
    [5, 'По ссылке открыли 5 раз'],
    [11, 'По ссылке открыли 11 раз'],
    [22, 'По ссылке открыли 22 раза'],
    [111, 'По ссылке открыли 111 раз'],
  ])('%d → «%s»', (views, text) => {
    expect(formatShareViews(views)).toBe(text);
  });
});
