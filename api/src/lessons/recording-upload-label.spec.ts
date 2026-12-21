import { DateTime } from 'luxon';
import { ANSWER_VIDEO_LIMITS } from '@xuanxue/shared';
import { recordingUploadLabel, uploadPercent } from './recording-upload-label';

const JERUSALEM = 'Asia/Jerusalem';

function utc(iso: string): Date {
  return DateTime.fromISO(iso, { zone: 'utc' }).toJSDate();
}

describe('recordingUploadLabel', () => {
  it('день недели и время — в поясе класса', () => {
    // Вторник 19:00 по Израилю зимой (UTC+2) = 17:00 UTC.
    const label = recordingUploadLabel(
      { title: 'Тайцзи', tz: JERUSALEM },
      utc('2026-12-22T17:00:00Z'),
    );

    expect(label).toBe('Тайцзи, вт 19:00');
  });

  it('через переход на летнее время занятие остаётся в 19:00', () => {
    // Летом (UTC+3) то же «вт 19:00» — это 16:00 UTC.
    const label = recordingUploadLabel(
      { title: 'Тайцзи', tz: JERUSALEM },
      utc('2026-07-14T16:00:00Z'),
    );

    expect(label).toBe('Тайцзи, вт 19:00');
  });

  it('воскресенье — «вс», группа входит в подпись через точку', () => {
    const label = recordingUploadLabel(
      { title: 'Тайцзи', groupLabel: 'средняя группа', tz: JERUSALEM },
      utc('2026-12-27T08:30:00Z'),
    );

    expect(label).toBe('Тайцзи · средняя группа, вс 10:30');
  });

  it('поздний вечер UTC уже следующий день в поясе класса', () => {
    const label = recordingUploadLabel(
      { title: 'Нейгун', tz: JERUSALEM },
      utc('2026-12-22T23:00:00Z'),
    );

    expect(label).toBe('Нейгун, ср 01:00');
  });
});

describe('uploadPercent', () => {
  const PART = ANSWER_VIDEO_LIMITS.partBytes;

  it('считает принятые байты от общего размера, вниз до целого', () => {
    expect(uploadPercent(5, 8 * PART)).toBe(62);
  });

  it('ни одной части — ноль', () => {
    expect(uploadPercent(0, 8 * PART)).toBe(0);
  });

  it('все части приняты, файл не собран — 99, как на экране занятия', () => {
    expect(uploadPercent(8, 8 * PART)).toBe(99);
    expect(uploadPercent(9, 8 * PART)).toBe(99);
  });

  it('короткий хвост считается байтами, а не долей части: 12 из 13 частей — 96 %', () => {
    // 12 частей по partBytes и хвост в полчасти: часть от числа частей дала бы 92 %.
    expect(uploadPercent(12, 12.5 * PART)).toBe(96);
  });

  it('размер ноль — ноль, а не NaN', () => {
    expect(uploadPercent(3, 0)).toBe(0);
  });
});
