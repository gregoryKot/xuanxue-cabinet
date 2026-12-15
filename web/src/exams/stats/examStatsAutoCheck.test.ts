import { describe, expect, it } from 'vitest';
import { makeAutoCheck } from './examStatsFixtures';
import {
  bucketBarPercent,
  formatAutoCheckMedian,
  formatAutoCheckPerfect,
  formatBucketLabel,
  formatBucketLine,
} from './examStatsAutoCheck';

describe('автопроверка: строки', () => {
  it('«Без ошибок» склоняет «работ» по общему числу: 1, 2, 5, 11, 21', () => {
    const line = (worksCount: number) =>
      formatAutoCheckPerfect(makeAutoCheck({ worksCount, perfectCount: 1 }));
    expect(line(1)).toBe('Без ошибок — **1 из 1** работы');
    expect(line(2)).toBe('Без ошибок — **1 из 2** работ');
    expect(line(5)).toBe('Без ошибок — **1 из 5** работ');
    expect(line(11)).toBe('Без ошибок — **1 из 11** работ');
    expect(line(21)).toBe('Без ошибок — **1 из 21** работы');
  });

  it('медиана — целые проценты', () => {
    expect(formatAutoCheckMedian(makeAutoCheck({ medianCorrectPercent: 67 }))).toBe(
      'Обычно верно **67%** вопросов с вариантами',
    );
  });
});

describe('автопроверка: корзины', () => {
  const { buckets } = makeAutoCheck();
  const [b100, b75, , , b0] = buckets;
  const first = b100 ?? { fromPercent: 100, count: 0 };
  const last = b0 ?? first;
  const second = b75 ?? first;

  it('подписи: 100%, диапазон, «меньше 25%»', () => {
    expect(formatBucketLabel(first)).toBe('100%');
    expect(formatBucketLabel(second, first)).toBe('75–99%');
    expect(formatBucketLabel(last, buckets[3])).toBe('меньше 25%');
    expect(formatBucketLine(second, first)).toBe('75–99% — **3**');
  });

  it('полоска — от самой большой корзины', () => {
    expect(bucketBarPercent(first, buckets)).toBe(100);
    expect(bucketBarPercent(second, buckets)).toBe(75);
    expect(bucketBarPercent(last, buckets)).toBe(0);
  });
});
