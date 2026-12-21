import { describe, expect, it } from 'vitest';
import type { PublicRecordingDto } from '@xuanxue/shared';
import { describeRecording } from './publicRecordingText';

const RECORDING: PublicRecordingDto = {
  title: 'Занятие целиком',
  className: 'Тайцзи для начинающих',
  topic: 'Передача веса',
  startsAt: '2026-11-08T17:00:00.000Z',
  hasPoster: true,
};

describe('describeRecording', () => {
  it('день и время считаются в поясе зрителя, а не в UTC', () => {
    expect(describeRecording(RECORDING, 'Asia/Jerusalem').when).toBe(
      'Вс, 8 ноября, 19:00',
    );
    expect(describeRecording(RECORDING, 'Australia/Sydney').when).toBe(
      'Пн, 9 ноября, 04:00',
    );
  });

  it('название занятия, тема и название записи идут как есть', () => {
    expect(describeRecording(RECORDING, 'UTC')).toMatchObject({
      heading: 'Тайцзи для начинающих',
      topic: 'Передача веса',
      recordingTitle: 'Занятие целиком',
    });
  });

  it('пустая тема и пустое название записи не рисуются', () => {
    const caption = describeRecording({ ...RECORDING, topic: '  ', title: '' }, 'UTC');
    expect(caption.topic).toBeNull();
    expect(caption.recordingTitle).toBeNull();
  });
});
