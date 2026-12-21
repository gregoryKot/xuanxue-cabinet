// Текст и числа полосы загрузки (uploadProgressText.ts): чистые функции.
import { describe, expect, it } from 'vitest';
import {
  isAssemblingFile,
  plainProgressText,
  progressAnnouncement,
  uploadPercent,
  uploadProgressText,
} from './uploadProgressText';

const NBSP = ' ';
const bytes = (confirmedBytes: number, inFlightBytes: number, totalBytes = 100) => ({
  confirmedBytes,
  inFlightBytes,
  totalBytes,
});

describe('uploadPercent', () => {
  it('принятые байты и байты «в полёте» складываются, процент целый', () => {
    expect(uploadPercent(bytes(40, 2.9))).toBe(42);
    expect(uploadPercent(bytes(0, 0))).toBe(0);
  });

  it('при повторе части процент возвращается к принятому, ниже не падает', () => {
    expect(uploadPercent(bytes(40, 8))).toBe(48);
    expect(uploadPercent(bytes(40, 0))).toBe(40);
  });

  it('«в полёте» не выходит за остаток файла; пустой файл — 0, без деления на ноль', () => {
    expect(uploadPercent(bytes(90, 50))).toBe(99);
    expect(uploadPercent(bytes(0, 0, 0))).toBe(0);
    expect(uploadPercent(bytes(-5, -5))).toBe(0);
  });

  it('без ошибки округления: 580 из 1000 — ровно 58', () => {
    expect(uploadPercent(bytes(500, 80, 1000))).toBe(58);
  });

  it('до ответа complete потолок 99 %', () => {
    expect(uploadPercent(bytes(100, 0))).toBe(99);
    expect(uploadPercent(bytes(99, 1))).toBe(99);
  });
});

describe('uploadProgressText', () => {
  it('без оценки — только процент', () => {
    expect(uploadProgressText(bytes(42, 0), null)).toBe(`**42${NBSP}%**`);
  });

  it('с оценкой — процент и «осталось около N минут»', () => {
    expect(uploadProgressText(bytes(42, 0), 6 * 60)).toBe(
      `**42${NBSP}%** · осталось около **6 минут**`,
    );
  });

  it('меньше минуты — без «около»', () => {
    expect(uploadProgressText(bytes(80, 0), 30)).toBe(
      `**80${NBSP}%** · осталось **меньше минуты**`,
    );
  });

  it('все байты приняты — «Собираем файл…», оценка не нужна', () => {
    expect(isAssemblingFile(bytes(100, 0))).toBe(true);
    expect(isAssemblingFile(bytes(0, 0, 0))).toBe(false);
    expect(uploadProgressText(bytes(100, 0), 120)).toBe('Собираем файл…');
  });

  it('для aria-valuetext звёздочки убираются', () => {
    expect(plainProgressText(uploadProgressText(bytes(42, 0), 360))).toBe(
      `42${NBSP}% · осталось около 6 минут`,
    );
  });
});

describe('progressAnnouncement', () => {
  it.each([
    [0, ''],
    [24, ''],
    [25, `Загружено 25${NBSP}%`],
    [49, `Загружено 25${NBSP}%`],
    [50, `Загружено 50${NBSP}%`],
    [74, `Загружено 50${NBSP}%`],
    [75, `Загружено 75${NBSP}%`],
    [99, `Загружено 75${NBSP}%`],
  ])('%i %% → «%s»', (percent, text) => {
    expect(progressAnnouncement(percent)).toBe(text);
  });
});
