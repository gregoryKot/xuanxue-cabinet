import { describe, expect, it } from 'vitest';
import type { LessonRecordingSummaryDto } from '@xuanxue/shared';
import { formatUploadsSummary } from './uploadsSummaryText';

const NO_PLAYBACK = {
  plays: 0,
  playFailures: 0,
  firstFrameMsTotal: 0,
  firstFrameSamples: 0,
};

function summary(uploaded: number, pending: number): LessonRecordingSummaryDto {
  return {
    periodDays: 30,
    lessonsPast: 3,
    lessonsWithRecording: 2,
    playback: NO_PLAYBACK,
    uploads: { uploaded, pending },
  };
}

describe('formatUploadsSummary', () => {
  it('пустая база — строки нет, без «0» и NaN', () => {
    expect(formatUploadsSummary(summary(0, 0))).toBe('');
  });

  it('ответ старого сервера без uploads (момент выката) — пусто, без падения', () => {
    const { uploads: _omitted, ...old } = summary(5, 5);
    expect(formatUploadsSummary(old as unknown as LessonRecordingSummaryDto)).toBe('');
  });

  it('загружено и есть незаконченная', () => {
    expect(formatUploadsSummary(summary(6, 1))).toBe(
      'За 30 дней файлом загружено **6 записей**, одна загрузка не закончена.',
    );
  });

  it.each([
    [1, 'загружена', 'запись'],
    [2, 'загружено', 'записи'],
    [5, 'загружено', 'записей'],
    [11, 'загружено', 'записей'],
    [21, 'загружена', 'запись'],
  ])('склонение записей: %i → %s %s', (n, verb, word) => {
    expect(formatUploadsSummary(summary(n, 0))).toBe(
      `За 30 дней файлом ${verb} **${n} ${word}**.`,
    );
  });

  it.each([
    [2, '2 загрузки не закончены'],
    [5, '5 загрузок не закончено'],
    [21, '21 загрузка не закончена'],
  ])('склонение незаконченных: %i', (n, phrase) => {
    expect(formatUploadsSummary(summary(3, n))).toBe(
      `За 30 дней файлом загружено **3 записи**, ${phrase}.`,
    );
  });

  it('ничего не загружено, но есть незаконченная — только про неё, с большой буквы', () => {
    expect(formatUploadsSummary(summary(0, 1))).toBe('Одна загрузка не закончена.');
    expect(formatUploadsSummary(summary(0, 3))).toBe('3 загрузки не закончены.');
  });
});
