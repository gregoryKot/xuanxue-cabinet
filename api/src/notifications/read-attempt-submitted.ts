// «Работу прислали на проверку» теряет смысл, когда работу проверили, — но
// уведомление само не гаснет: у учителя копились десятки непрочитанных строк
// про давно проверенные попытки. Поэтому оценка закрывает строки
// `attempt_submitted` по этой попытке у всего штата сразу, а не только у
// проверявшего: работу проверил один, а ждать её остальные уже не должны.
import type { DateTime } from 'luxon';
import type { Model } from 'mongoose';
import type { NotificationKind } from '@xuanxue/shared';
import type { NotificationRecord } from './notification.schema';

const ATTEMPT_SUBMITTED_KIND: NotificationKind = 'attempt_submitted';

/** Идемпотентно: условие `readAt: null` (в Mongo совпадает и с отсутствующим
 * полем) не трогает уже прочитанное и не сдвигает время отметки. Скрытые
 * (`dismissedAt`) отдельно не выделяем — им `readAt` тоже не мешает. */
export async function markAttemptSubmittedRead(
  model: Model<NotificationRecord>,
  attemptId: string,
  now: DateTime,
): Promise<number> {
  const { modifiedCount } = await model.updateMany(
    { kind: ATTEMPT_SUBMITTED_KIND, attemptId, readAt: null },
    { $set: { readAt: now.toJSDate() } },
  );
  return modifiedCount;
}
