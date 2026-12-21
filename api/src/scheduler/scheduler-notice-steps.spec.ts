// Шаги тика «ученикам» (scheduler-notice-steps.ts): упавший шаг даёт ноль в
// строке тика и не мешает следующим — тот же контракт, что у runStep.
import { DateTime } from 'luxon';
import { formatNoticeResults, runNoticeSteps } from './scheduler-notice-steps';

const NOW = DateTime.fromISO('2026-12-14T10:00:00Z', { zone: 'utc' });

// Как SchedulerService.step: ошибка шага — undefined, не исключение.
async function step<T>(
  _name: string,
  now: DateTime,
  run: (now: DateTime) => Promise<T>,
): Promise<T | undefined> {
  try {
    return await run(now);
  } catch {
    return undefined;
  }
}

const ok = { notified: 1 };

describe('runNoticeSteps', () => {
  it('собирает итоги всех шагов', async () => {
    const results = await runNoticeSteps(step, NOW, {
      remind: () => Promise.resolve({ reminded: 2 }),
      announceCancelled: () => Promise.resolve(ok),
      announceRecordings: () => Promise.resolve(ok),
      announceMaterials: () => Promise.resolve(ok),
      remindPayments: () => Promise.resolve({ reminded: 3 }),
      backfillExamResults: () => Promise.resolve({ sent: 4 }),
      announceUploads: () => Promise.resolve({ notified: 5 }),
    });

    expect(formatNoticeResults(results)).toBe(
      'reminded=2 cancelNotices=1 recordingNotices=1 materialNotices=1 ' +
        'paymentReminders=3 examBackfills=4 uploadNotices=5',
    );
  });

  it('упавшие шаги — ноль, остальные отработали', async () => {
    const fail = () => Promise.reject(new Error('сбой'));
    const results = await runNoticeSteps(step, NOW, {
      remind: fail,
      announceCancelled: fail,
      announceRecordings: fail,
      announceMaterials: fail,
      remindPayments: fail,
      backfillExamResults: fail,
      announceUploads: fail,
    });

    expect(results).toEqual({
      reminded: 0,
      cancelNotices: 0,
      recordingNotices: 0,
      materialNotices: 0,
      paymentReminders: 0,
      examBackfills: 0,
      uploadNotices: 0,
    });
  });
});
