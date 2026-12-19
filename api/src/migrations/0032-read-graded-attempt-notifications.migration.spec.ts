// Миграция 0032 против настоящей Mongo: строки кладём коллекциями напрямую, как
// они лежат на проде (attemptId в notifications — строка, в оценках — ObjectId),
// результат читаем моделью уведомлений (read-after-write).
import { Types, type Connection, type Model } from 'mongoose';
import type { NotificationKind } from '@xuanxue/shared';
import {
  NotificationRecord,
  NotificationSchema,
} from '../notifications/notification.schema';
import { openMemoryMongo, type MemoryMongo } from '../test-support/mongo-memory';
import { readGradedAttemptNotifications } from './0032-read-graded-attempt-notifications.migration';

describe('Миграция 0032-read-graded-attempt-notifications', () => {
  let memory: MemoryMongo;
  let connection: Connection;
  let notifications: Model<NotificationRecord>;
  const gradedAttempt = new Types.ObjectId();
  const pendingAttempt = new Types.ObjectId();

  function db() {
    if (!connection.db) throw new Error('тестовое соединение с БД ещё не готово');
    return connection.db;
  }

  beforeAll(async () => {
    memory = await openMemoryMongo();
    connection = memory.connection;
    notifications = connection.model<NotificationRecord>(
      NotificationRecord.name,
      NotificationSchema,
    );
  }, 60_000);

  afterAll(async () => {
    await memory.stop();
  });

  beforeEach(async () => {
    await Promise.all([
      notifications.deleteMany({}),
      db().collection('exam_gradings').deleteMany({}),
    ]);
    await db()
      .collection('exam_gradings')
      .insertOne({ attemptId: gradedAttempt, outcome: 'passed' });
  });

  async function insertRow(
    userId: string,
    kind: NotificationKind,
    attempt: Types.ObjectId,
    extra: Record<string, unknown> = {},
  ) {
    await db()
      .collection('notifications')
      .insertOne({ userId, kind, attemptId: attempt.toString(), ...extra });
  }

  async function readAtOf(
    userId: string,
    kind: NotificationKind,
    attempt: Types.ObjectId,
  ) {
    const row = await notifications
      .findOne({ userId, kind, attemptId: attempt.toString() })
      .lean();
    if (!row) throw new Error('строка не найдена');
    return row.readAt ?? null;
  }

  it('проверенная работа — прочитано у всех, непроверенная и другие виды — нет', async () => {
    await insertRow('t1', 'attempt_submitted', gradedAttempt);
    await insertRow('t2', 'attempt_submitted', gradedAttempt, { readAt: null });
    await insertRow('t1', 'attempt_submitted', pendingAttempt);
    await insertRow('s1', 'exam_result', gradedAttempt);

    const report = await readGradedAttemptNotifications.up(db());

    expect(report).toEqual(['уведомлений отмечено прочитанными: 2']);
    expect(await readAtOf('t1', 'attempt_submitted', gradedAttempt)).toBeInstanceOf(Date);
    expect(await readAtOf('t2', 'attempt_submitted', gradedAttempt)).toBeInstanceOf(Date);
    expect(await readAtOf('t1', 'attempt_submitted', pendingAttempt)).toBeNull();
    expect(await readAtOf('s1', 'exam_result', gradedAttempt)).toBeNull();
  });

  it('уже прочитанное не трогает, повторный прогон ничего не меняет', async () => {
    const earlier = new Date('2026-09-01T10:00:00Z');
    await insertRow('t1', 'attempt_submitted', gradedAttempt, { readAt: earlier });
    await insertRow('t2', 'attempt_submitted', gradedAttempt);

    await readGradedAttemptNotifications.up(db());
    const afterFirst = await readAtOf('t2', 'attempt_submitted', gradedAttempt);
    const second = await readGradedAttemptNotifications.up(db());

    expect(second).toEqual(['уведомлений отмечено прочитанными: 0']);
    expect(await readAtOf('t1', 'attempt_submitted', gradedAttempt)).toEqual(earlier);
    expect(await readAtOf('t2', 'attempt_submitted', gradedAttempt)).toEqual(afterFirst);
  });

  it('пустая коллекция оценок — ничего не падает и не меняется', async () => {
    await db().collection('exam_gradings').deleteMany({});
    await insertRow('t1', 'attempt_submitted', gradedAttempt);

    const report = await readGradedAttemptNotifications.up(db());

    expect(report).toEqual(['уведомлений отмечено прочитанными: 0']);
    expect(await readAtOf('t1', 'attempt_submitted', gradedAttempt)).toBeNull();
  });
});
