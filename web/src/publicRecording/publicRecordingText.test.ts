import { describe, expect, it } from 'vitest';
import type { PublicRecordingDto } from '@xuanxue/shared';
import { describeRecording } from './publicRecordingText';

// Тот же год, что у занятия: год в дате не нужен.
const NOW = '2026-12-21T10:00:00.000Z';
const RECORDING: PublicRecordingDto = {
  title: 'Занятие целиком',
  className: 'Тайцзи для начинающих',
  topic: 'Передача веса',
  startsAt: '2026-11-08T17:00:00.000Z',
  hasPoster: true,
};

describe('describeRecording', () => {
  it('день и время считаются в поясе зрителя, а не в UTC', () => {
    expect(describeRecording(RECORDING, NOW, 'Asia/Jerusalem').when).toBe(
      'Вс, 8 ноября, 19:00',
    );
    expect(describeRecording(RECORDING, NOW, 'Australia/Sydney').when).toBe(
      'Пн, 9 ноября, 04:00',
    );
  });

  it('занятие не в этом году — год дописывается; граница года считается в поясе зрителя', () => {
    const when = (now: string, tz: string) => describeRecording(RECORDING, now, tz).when;
    expect(when('2027-02-01T10:00:00.000Z', 'UTC')).toBe('Вс, 8 ноября 2026, 17:00');
    // 31 декабря 2026 22:30 UTC в Сиднее уже 2027-01-01, занятие 2026-го — прошлый год.
    expect(when('2026-12-31T22:30:00.000Z', 'Australia/Sydney')).toBe(
      'Пн, 9 ноября 2026, 04:00',
    );
    expect(when('2026-12-31T22:30:00.000Z', 'UTC')).toBe('Вс, 8 ноября, 17:00');
  });

  it('название занятия, тема и название записи идут как есть', () => {
    expect(describeRecording(RECORDING, NOW, 'UTC')).toMatchObject({
      heading: 'Тайцзи для начинающих',
      topic: 'Передача веса',
      recordingTitle: 'Занятие целиком',
    });
  });

  it('пустая тема и пустое название записи не рисуются', () => {
    const caption = describeRecording(
      { ...RECORDING, topic: '  ', title: '' },
      NOW,
      'UTC',
    );
    expect(caption.topic).toBeNull();
    expect(caption.recordingTitle).toBeNull();
  });
});
