import { describe, expect, it } from 'vitest';
import { stubViewerTimeZone } from '../test-support/viewerTimeZone';
import { lessonPagePath, lessonUploadLabel } from './lessonUploadLabel';

stubViewerTimeZone();

const LESSON = { classId: 'c1', startsAt: '2026-09-08T16:00:00Z' };

describe('lessonUploadLabel', () => {
  it('название занятия расписания и дата: так занятие названо на его странице', () => {
    const label = lessonUploadLabel(LESSON, [
      { id: 'c1', title: 'Тайцзи', groupLabel: 'начинающие' },
    ]);

    expect(label).toBe('Тайцзи · начинающие, Вт, 8 сентября, 19:00');
  });

  it('занятие расписания не нашлось — одна дата, без «undefined»', () => {
    expect(lessonUploadLabel(LESSON, [])).toBe('Вт, 8 сентября, 19:00');
  });
});

describe('lessonPagePath', () => {
  it('адрес страницы занятия', () => {
    expect(lessonPagePath('l1')).toBe('/planning/l1');
  });
});
