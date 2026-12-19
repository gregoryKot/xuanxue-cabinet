// Уведомления «Работу прислали на проверку» у проверенных работ (после фикса в
// InAppExamNotifier.notifyExamGraded такие строки гасятся сами). До фикса они
// оставались непрочитанными навсегда: у учителя набралось 76 при одной
// ожидающей работе.
//
// Правила.
// (а) Берём `attempt_submitted` без `readAt` (null или поля нет), чей `attemptId`
//     есть среди `exam_gradings.attemptId`. Типы разные: в notifications id —
//     строка, в оценках — ObjectId, поэтому сопоставляем через toString.
// (б) Ставим `readAt` текущим временем. Скрытые строки не выделяем.
// Идемпотентна: прочитанное повторный прогон не выбирает. Expand → contract:
// старый код читает `readAt` как обычно.
import { DateTime } from 'luxon';
import type { mongo } from 'mongoose';

type Db = mongo.Db;

const NOTIFICATIONS = 'notifications';
const GRADINGS = 'exam_gradings';
const KIND = 'attempt_submitted';

export const readGradedAttemptNotifications = {
  id: '0032-read-graded-attempt-notifications',
  async up(db: Db): Promise<string[]> {
    const gradings = await db
      .collection<{ attemptId: mongo.ObjectId }>(GRADINGS)
      .find({}, { projection: { attemptId: 1 } })
      .toArray();
    const gradedIds = gradings.map((grading) => grading.attemptId.toString());
    if (gradedIds.length === 0) return ['уведомлений отмечено прочитанными: 0'];

    const { modifiedCount } = await db
      .collection(NOTIFICATIONS)
      .updateMany(
        { kind: KIND, attemptId: { $in: gradedIds }, readAt: null },
        { $set: { readAt: DateTime.utc().toJSDate() } },
      );
    return [`уведомлений отмечено прочитанными: ${modifiedCount}`];
  },
};
