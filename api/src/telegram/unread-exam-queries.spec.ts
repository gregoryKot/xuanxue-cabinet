// Разбор строки ленты для досылки (ADR-0201): без итога строка в список не идёт —
// выборка такие уже отсекает, разбор держит это и сам, не полагаясь на фильтр.
import type { RawLeanNotification } from '../notifications/notification.mapper';
import { toUnreadExamItem } from './unread-exam-queries';

function row(fields: Partial<RawLeanNotification>): RawLeanNotification {
  return { userId: 'u1', kind: 'exam_result', ...fields } as RawLeanNotification;
}

describe('toUnreadExamItem', () => {
  it('строка с итогом — пункт списка', () => {
    expect(toUnreadExamItem(row({ outcome: 'needs_work' }))).toEqual({
      examTitle: undefined,
      outcome: 'needs_work',
    });
  });

  it('строка без итога — null', () => {
    expect(toUnreadExamItem(row({}))).toBeNull();
  });
});
