// Фейковый ChannelConfigService для юнит-тестов бота: два upsert-а заменены
// заглушками, а connectPersonalChat — НАСТОЯЩИЙ (прототип), чтобы тест видел,
// какой из двух каналов выбран по ролям, и не расходился с боевым выбором
// (ADR-0200). Без Mongo и без DI.
import { ChannelConfigService } from './channel-config.service';

export function fakeChannelConfig(upserts: {
  upsertTelegramChat: jest.Mock;
  upsertPersonalTelegramChat: jest.Mock;
}): ChannelConfigService {
  return Object.assign(
    Object.create(ChannelConfigService.prototype) as ChannelConfigService,
    upserts,
  );
}
