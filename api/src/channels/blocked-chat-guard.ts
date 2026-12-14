// Личный чат, в который Telegram не пускает бота, выключается (ADR-0200).
// Бот считает человека подключённым по активному каналу (telegram/personal-chats.ts,
// кабинет — по нему же, `botChatActive`); без этого шага заблокировавший бота
// ученик оставался «подключённым» навсегда, а каждая отправка молча падала с
// 403 — кабинет не предлагал заново нажать «Старт». Повторное подключение —
// /start: findOrReviveChannel оживляет канал. 403 в Bot API — «bot was blocked
// by the user», «bot can't initiate conversation with a user», «user is
// deactivated»; в группе 403 значит «бота выгнали», это ведёт ChatMemberHandler
// (ADR-0015), поэтому трогаем только личные чаты — положительный chatId.
import { Injectable, Logger } from '@nestjs/common';
import { ChannelConfigService } from './channel-config.service';
import { isTelegramApiError } from './telegram-errors';

const FORBIDDEN_CODE = 403;
const PERSONAL_CHAT_ID_RE = /^\d+$/;

/** Чистое решение «выключать ли канал» — отдельно от Mongo, чтобы тестироваться
 * без неё. */
export function shouldDeactivateChat(chatId: string, err: unknown): boolean {
  return (
    isTelegramApiError(err) &&
    err.code === FORBIDDEN_CODE &&
    PERSONAL_CHAT_ID_RE.test(chatId)
  );
}

@Injectable()
export class BlockedChatGuard {
  private readonly logger = new Logger(BlockedChatGuard.name);

  constructor(private readonly channelConfig: ChannelConfigService) {}

  /** Не бросает: зовётся из catch отправки, второй сбой не должен её ронять. */
  async onSendError(chatId: string, err: unknown): Promise<void> {
    if (!shouldDeactivateChat(chatId, err)) return;
    try {
      await this.channelConfig.deactivateTelegramChat(chatId);
      this.logger.log({ chatId }, 'личный чат выключен: Telegram ответил 403');
    } catch (failure) {
      const kind = failure instanceof Error ? failure.name : typeof failure;
      this.logger.warn({ chatId }, `личный чат не выключен после 403: ${kind}`);
    }
  }
}
