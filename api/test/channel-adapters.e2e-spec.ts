// Регрессия, прод 2026-12-20: канал ВК создавался в интерфейсе, а разовая
// рассылка в него висела в «Отправляется» — VkAdapter не был включён в
// CHANNEL_ADAPTERS, и DeliveryRunnerService получал «Канал типа «vk» пока не
// поддерживается». Юнит-тест реестра этого не видел: он собирает реестр из
// своих заглушек, а ошибка была в проводке модуля — поэтому проверка идёт на
// настоящем AppModule.
import { CHANNEL_TYPES } from '@xuanxue/shared';
import { ChannelAdapterRegistry } from '../src/channels/channel-adapter.registry';
import { createTestApp, type TestApp } from './e2e-support/create-app';

describe('Адаптеры каналов (e2e)', () => {
  let testApp: TestApp;

  beforeAll(async () => {
    testApp = await createTestApp();
  }, 60_000);

  afterAll(async () => {
    await testApp.close();
  });

  it.each(CHANNEL_TYPES)('у типа «%s» есть адаптер своего типа', (type) => {
    const registry = testApp.app.get(ChannelAdapterRegistry, { strict: false });

    expect(registry.get(type).type).toBe(type);
  });
});
