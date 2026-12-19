// Какой статус рассылки виден у занятия — чистая логика без DOM (CLAUDE.md,
// правило 2).
import { describe, expect, it } from 'vitest';
import { visibleLessonBroadcast } from './lessonBroadcastStatus';

const CANCELLED = { status: 'cancelled', kind: 'lesson_link' } as const;
const SENT = { status: 'sent', kind: 'lesson_link' } as const;

describe('visibleLessonBroadcast', () => {
  it('очное занятие с отменённой рассылкой — статуса нет: ссылка ему не нужна', () => {
    expect(visibleLessonBroadcast(CANCELLED, 'offline')).toBeUndefined();
  });

  it('онлайн- и смешанное занятие — отменённая рассылка остаётся на виду', () => {
    expect(visibleLessonBroadcast(CANCELLED, 'online')).toEqual(CANCELLED);
    expect(visibleLessonBroadcast(CANCELLED, 'both')).toEqual(CANCELLED);
  });

  it('класс неизвестен — отменённая рассылка видна: скрываем только заведомо очное', () => {
    expect(visibleLessonBroadcast(CANCELLED, undefined)).toEqual(CANCELLED);
  });

  it('остальные статусы у очного занятия не прячутся', () => {
    expect(visibleLessonBroadcast(SENT, 'offline')).toEqual(SENT);
  });

  it('рассылки нет — нечего показывать', () => {
    expect(visibleLessonBroadcast(undefined, 'online')).toBeUndefined();
  });
});
