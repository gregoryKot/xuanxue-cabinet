// «Подключить личный чат» как побочный шаг чужого сценария (ADR-0200): вход
// через Telegram, deep link бота «Отправить видео»/«Скриншот оплаты». Главное
// дело человека там — войти или прислать файл; сбой Mongo при заведении канала
// его не должен ломать, поэтому ошибка ловится и уходит в warn. Одна
// реализация на все три места (CLAUDE.md «Одна механика — один компонент»).
// В лог — только имя ошибки: текст драйвера Mongo несёт значения ключа
// (telegramId), а PII в логи не попадает (CLAUDE.md «Логи»).
import { Logger } from '@nestjs/common';
import type { UserRole } from '@xuanxue/shared';
import type { ChannelConfigService } from './channel-config.service';

const logger = new Logger('PersonalChatConnect');

export async function connectPersonalChatSafely(
  channelConfig: ChannelConfigService,
  user: { telegramId?: number; name: string; roles: UserRole[] },
): Promise<void> {
  const { telegramId } = user;
  if (telegramId === undefined) return;
  try {
    await channelConfig.connectPersonalChat({
      telegramId,
      name: user.name,
      roles: user.roles,
    });
  } catch (err) {
    const kind = err instanceof Error ? err.name : typeof err;
    logger.warn(`личный чат с ботом не подключён: ${kind}`);
  }
}
