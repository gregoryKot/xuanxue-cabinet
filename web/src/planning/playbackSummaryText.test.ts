import { describe, expect, it } from 'vitest';
import type { LessonRecordingSummaryDto } from '@xuanxue/shared';
import { formatPlaybackSummary } from './playbackSummaryText';
import { recordingSummaryText } from './RecordingSummaryNote';
import { EMPTY_SUMMARY, NO_PLAYBACK } from '../test-support/recordingSummaryFixtures';

function summary(
  playback: Partial<LessonRecordingSummaryDto['playback']>,
  lessonsPast = 4,
): LessonRecordingSummaryDto {
  return { ...EMPTY_SUMMARY, lessonsPast, playback: { ...NO_PLAYBACK, ...playback } };
}

describe('formatPlaybackSummary', () => {
  it('чистая база — пусто: «Пока нечего показать» уже сказано первой фразой', () => {
    expect(formatPlaybackSummary(summary({}, 0))).toBe('');
  });

  it('ответ старого сервера без поля playback (момент выката) — пусто, без падения', () => {
    const { playback: _omitted, ...old } = summary({});
    expect(formatPlaybackSummary(old as LessonRecordingSummaryDto)).toBe('');
  });

  it('занятия есть, запусков нет — честное «пока никто не запускал», без нулей и NaN', () => {
    expect(formatPlaybackSummary(summary({}))).toBe(
      'Записи, загруженные за 30 дней, пока никто не запускал.',
    );
  });

  it('пример из ТЗ: 124 запуска, 3 сбоя, около 2 секунд', () => {
    expect(
      formatPlaybackSummary(
        summary({
          plays: 124,
          playFailures: 3,
          firstFrameMsTotal: 124 * 2000,
          firstFrameSamples: 124,
        }),
      ),
    ).toBe(
      'Записи, загруженные за 30 дней, запускали **124 раза**, 3 раза видео не открылось. До первого кадра — около 2 секунд.',
    );
  });

  it('без сбоев хвоста про сбои нет; «1 раз», «около 21 секунды»', () => {
    expect(
      formatPlaybackSummary(
        summary({ plays: 1, firstFrameMsTotal: 21_000, firstFrameSamples: 1 }),
      ),
    ).toBe(
      'Записи, загруженные за 30 дней, запускали **1 раз**. До первого кадра — около 21 секунды.',
    );
  });

  it('быстрый старт — «меньше секунды»; пять сбоев — «5 раз»', () => {
    expect(
      formatPlaybackSummary(
        summary({
          plays: 2,
          playFailures: 5,
          firstFrameMsTotal: 600,
          firstFrameSamples: 2,
        }),
      ),
    ).toBe(
      'Записи, загруженные за 30 дней, запускали **2 раза**, 5 раз видео не открылось. До первого кадра — меньше секунды.',
    );
  });

  it('только сбои, замеров времени нет — без фразы про первый кадр', () => {
    expect(formatPlaybackSummary(summary({ playFailures: 1 }))).toBe(
      'Записи, загруженные за 30 дней, ни разу не запустились: **1 раз** видео не открылось.',
    );
  });
});

describe('recordingSummaryText', () => {
  it('чистая база — одна фраза, без висящего пробела', () => {
    expect(recordingSummaryText(EMPTY_SUMMARY)).toBe(
      'Пока нечего показать: за 30 дней ни одного прошедшего занятия.',
    );
  });

  it('обе фразы через пробел', () => {
    expect(recordingSummaryText(summary({ plays: 2 }))).toBe(
      'За 30 дней прошло 4 занятия, ни у одного нет записи. Записи, загруженные за 30 дней, запускали **2 раза**.',
    );
  });

  it('третья фраза — загрузки файлом (ADR-0208)', () => {
    const text = recordingSummaryText({
      ...summary({}),
      uploads: { uploaded: 6, pending: 1 },
    });

    expect(text).toBe(
      'За 30 дней прошло 4 занятия, ни у одного нет записи. Записи, загруженные за 30 дней, пока никто не запускал. За 30 дней файлом загружено **6 записей**, одна загрузка не закончена.',
    );
  });
});
