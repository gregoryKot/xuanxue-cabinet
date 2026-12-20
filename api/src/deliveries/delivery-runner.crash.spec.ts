// Регрессия, прод 2026-12-20: адаптер бросил исключение (тип канала без
// адаптера) — доставка навсегда осталась в «Отправляется», учитель не узнал.
// Против настоящей Mongo, обвязка — delivery-runner.test-support.ts.
import type { SendResult } from '../channels/channel-adapter';
import { DELIVERY_CRASH_MESSAGE } from './delivery-runner.settle';
import {
  NOW,
  buildRunner,
  clearRunnerTest,
  fakeNotifier,
  seedDelivery,
  setupRunnerTest,
  type RunnerTestContext,
} from './delivery-runner.test-support';

describe('DeliveryRunnerService.run — сбой вне адаптера', () => {
  let ctx: RunnerTestContext;

  beforeAll(async () => {
    ctx = await setupRunnerTest();
  }, 60_000);

  afterAll(async () => {
    await ctx.memory.stop();
  });

  afterEach(async () => {
    await clearRunnerTest(ctx);
  });

  it('исключение — попытка с повтором через 2 и 10 минут, потом failed и уведомление', async () => {
    const send = jest
      .fn<Promise<SendResult>, unknown[]>()
      .mockRejectedValue(new Error('секретная подробность'));
    const notifier = fakeNotifier();
    const runner = buildRunner(ctx, { type: 'telegram', send }, notifier);
    const { broadcastId } = await seedDelivery(ctx);

    expect(await runner.run(NOW)).toEqual({ sent: 0, failed: 0 });
    let delivery = await ctx.deliveryModel.findOne({}).lean();
    expect(delivery?.status).toBe('pending');
    expect(delivery?.attempts).toBe(1);
    expect(delivery?.nextAttemptAt?.toISOString()).toBe(NOW.plus({ minutes: 2 }).toISO());

    await runner.run(NOW.plus({ minutes: 2 }));
    const last = await runner.run(NOW.plus({ minutes: 12 }));

    expect(last).toEqual({ sent: 0, failed: 1 });
    delivery = await ctx.deliveryModel.findOne({}).lean();
    expect(delivery?.status).toBe('failed');
    expect(delivery?.attempts).toBe(3);
    expect(notifier.calls).toHaveLength(1);
    // Текст исключения наружу не уходит — только общий.
    expect(notifier.calls[0]?.error).toBe(DELIVERY_CRASH_MESSAGE);
    const broadcast = await ctx.broadcastModel.findById(broadcastId).lean();
    expect(broadcast?.status).toBe('failed');
  });

  it('после сбоя следующая попытка может уйти', async () => {
    const send = jest
      .fn<Promise<SendResult>, unknown[]>()
      .mockRejectedValueOnce(new Error('разово'))
      .mockResolvedValue({ status: 'sent' });
    const runner = buildRunner(ctx, { type: 'telegram', send }, fakeNotifier());
    await seedDelivery(ctx);

    await runner.run(NOW);
    const second = await runner.run(NOW.plus({ minutes: 2 }));

    expect(second).toEqual({ sent: 1, failed: 0 });
    const delivery = await ctx.deliveryModel.findOne({}).lean();
    expect(delivery?.status).toBe('sent');
  });
});
