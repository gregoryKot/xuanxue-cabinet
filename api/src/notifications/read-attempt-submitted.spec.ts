// Против настоящей Mongo: сдал → у двух сотрудников непрочитано → проверили →
// у обоих прочитано; чужая попытка и другие виды не тронуты (read-after-write).
import { DateTime } from 'luxon';
import type { Connection, Model } from 'mongoose';
import type { NotificationKind } from '@xuanxue/shared';
import { openMemoryMongo, type MemoryMongo } from '../test-support/mongo-memory';
import { NotificationRecord, NotificationSchema } from './notification.schema';
import { markAttemptSubmittedRead } from './read-attempt-submitted';

const NOW = DateTime.fromISO('2026-09-17T09:00:00Z', { zone: 'utc' });
const ATTEMPT = '507f1f77bcf86cd799439011';
const OTHER_ATTEMPT = '507f1f77bcf86cd799439022';

describe('markAttemptSubmittedRead', () => {
  let memory: MemoryMongo;
  let connection: Connection;
  let model: Model<NotificationRecord>;

  beforeAll(async () => {
    memory = await openMemoryMongo();
    connection = memory.connection;
    model = connection.model<NotificationRecord>(
      NotificationRecord.name,
      NotificationSchema,
    );
  }, 60_000);

  afterAll(async () => {
    await memory.stop();
  });

  afterEach(async () => {
    await model.deleteMany({});
  });

  async function readAtOf(userId: string, kind: NotificationKind, attemptId: string) {
    const row = await model.findOne({ userId, kind, attemptId }).lean();
    if (!row) throw new Error('строка не найдена');
    return row.readAt ?? null;
  }

  it('у всего штата прочитано, чужая попытка и другие виды не тронуты', async () => {
    await model.create([
      { userId: 't1', kind: 'attempt_submitted', attemptId: ATTEMPT, readAt: null },
      { userId: 't2', kind: 'attempt_submitted', attemptId: ATTEMPT, readAt: null },
      { userId: 't1', kind: 'attempt_submitted', attemptId: OTHER_ATTEMPT, readAt: null },
      { userId: 't1', kind: 'exam_result', attemptId: ATTEMPT, readAt: null },
    ]);

    const changed = await markAttemptSubmittedRead(model, ATTEMPT, NOW);

    expect(changed).toBe(2);
    expect(await readAtOf('t1', 'attempt_submitted', ATTEMPT)).toEqual(NOW.toJSDate());
    expect(await readAtOf('t2', 'attempt_submitted', ATTEMPT)).toEqual(NOW.toJSDate());
    expect(await readAtOf('t1', 'attempt_submitted', OTHER_ATTEMPT)).toBeNull();
    expect(await readAtOf('t1', 'exam_result', ATTEMPT)).toBeNull();
  });

  it('уже прочитанное не перезаписывается', async () => {
    const earlier = DateTime.fromISO('2026-09-16T09:00:00Z', { zone: 'utc' });
    await model.create({
      userId: 't1',
      kind: 'attempt_submitted',
      attemptId: ATTEMPT,
      readAt: earlier.toJSDate(),
    });

    const changed = await markAttemptSubmittedRead(model, ATTEMPT, NOW);

    expect(changed).toBe(0);
    expect(await readAtOf('t1', 'attempt_submitted', ATTEMPT)).toEqual(
      earlier.toJSDate(),
    );
  });
});
