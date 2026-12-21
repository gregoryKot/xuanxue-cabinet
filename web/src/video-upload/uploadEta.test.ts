// Оценка «осталось около N минут» (uploadEta.ts): чистая логика с явным now.
import { describe, expect, it } from 'vitest';
import { formatEtaPhrase, UploadEtaEstimator } from './uploadEta';

const MB = 1024 * 1024;
const SECOND = 1000;

describe('UploadEtaEstimator', () => {
  it('первые 5 секунд оценки нет — число не скачет', () => {
    const eta = new UploadEtaEstimator();
    eta.add(0, 0);
    eta.add(4 * SECOND, 40 * MB);

    expect(eta.secondsLeft(100 * MB)).toBeNull();
  });

  it('равномерная скорость 1 МиБ/с: на остаток 60 МиБ — 60 секунд', () => {
    const eta = new UploadEtaEstimator();
    for (let second = 0; second <= 6; second += 1) eta.add(second * SECOND, second * MB);

    expect(eta.secondsLeft(60 * MB)).toBeCloseTo(60, 5);
  });

  it('скорость считается по окну: после ускорения оценка падает', () => {
    const eta = new UploadEtaEstimator();
    for (let second = 0; second <= 20; second += 1) eta.add(second * SECOND, second * MB);
    const slow = eta.secondsLeft(100 * MB);
    for (let second = 21; second <= 60; second += 1) {
      eta.add(second * SECOND, (20 + (second - 20) * 4) * MB);
    }

    expect(eta.secondsLeft(100 * MB)).toBeLessThan((slow ?? 0) / 2);
  });

  it('пауза дольше 10 секунд: окно начинается заново, простой скорость не съедает', () => {
    const eta = new UploadEtaEstimator();
    for (let second = 0; second <= 6; second += 1) eta.add(second * SECOND, second * MB);
    eta.add(120 * SECOND, 7 * MB);

    expect(eta.secondsLeft(10 * MB)).toBeNull();
    for (let second = 121; second <= 127; second += 1) {
      eta.add(second * SECOND, (7 + second - 120) * MB);
    }
    expect(eta.secondsLeft(10 * MB)).toBeCloseTo(10, 5);
  });

  it('байты уменьшились (часть пошла заново) — окно сбрасывается', () => {
    const eta = new UploadEtaEstimator();
    for (let second = 0; second <= 6; second += 1) eta.add(second * SECOND, second * MB);
    eta.add(7 * SECOND, 0);

    expect(eta.secondsLeft(10 * MB)).toBeNull();
  });

  it('скорость ноль, время назад, нечего догружать — null, не NaN и не бесконечность', () => {
    const stalled = new UploadEtaEstimator();
    for (let second = 0; second <= 8; second += 1) stalled.add(second * SECOND, 5 * MB);
    expect(stalled.secondsLeft(10 * MB)).toBeNull();

    const back = new UploadEtaEstimator();
    back.add(10 * SECOND, MB);
    back.add(2 * SECOND, 2 * MB);
    expect(back.secondsLeft(MB)).toBeNull();

    const running = new UploadEtaEstimator();
    for (let second = 0; second <= 6; second += 1)
      running.add(second * SECOND, second * MB);
    expect(running.secondsLeft(0)).toBeNull();
    expect(running.secondsLeft(-5)).toBeNull();
    expect(new UploadEtaEstimator().secondsLeft(MB)).toBeNull();
  });
});

describe('UploadEtaEstimator — окно и пределы', () => {
  it('отметки старше окна отбрасываются: скорость считается по последним 20 секундам', () => {
    const eta = new UploadEtaEstimator();
    for (let second = 0; second <= 40; second += 1) {
      eta.add(second * SECOND, (second < 20 ? second : 20 + (second - 20) * 5) * MB);
    }

    expect(eta.secondsLeft(100 * MB)).toBeCloseTo(20, 0);
  });

  it('скорость, от которой остаток даёт бесконечность, — null', () => {
    const eta = new UploadEtaEstimator();
    eta.add(0, 0);
    eta.add(6 * SECOND, 1e-320);

    expect(eta.secondsLeft(1e10)).toBeNull();
  });
});

describe('formatEtaPhrase', () => {
  it.each([
    [0, false, 'меньше минуты'],
    [59, false, 'меньше минуты'],
    [60, true, '1 минуты'],
    [6 * 60, true, '6 минут'],
    [22 * 60, true, '22 минут'],
    [21 * 60, true, '21 минуты'],
    [59 * 60, true, '59 минут'],
    [3600, true, '1 часа'],
    [80 * 60, true, '1 часа 20 минут'],
    [83 * 60, true, '1 часа 25 минут'],
    [2 * 3600 + 5 * 60, true, '2 часов 5 минут'],
    [5 * 3600, true, '5 часов'],
  ])('%i с → «%s»', (seconds, isApproximate, text) => {
    expect(formatEtaPhrase(seconds)).toEqual({ isApproximate, text });
  });

  it('нет оценки и мусор — null', () => {
    expect(formatEtaPhrase(null)).toBeNull();
    expect(formatEtaPhrase(Number.NaN)).toBeNull();
    expect(formatEtaPhrase(Number.POSITIVE_INFINITY)).toBeNull();
    expect(formatEtaPhrase(-1)).toBeNull();
  });
});
