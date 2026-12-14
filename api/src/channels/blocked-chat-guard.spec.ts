// 403 от Telegram при личной отправке выключает канал (ADR-0200). Решение —
// чистая функция; вызов — с фейковым ChannelConfigService, без Mongo.
import type { ChannelConfigService } from './channel-config.service';
import { BlockedChatGuard, shouldDeactivateChat } from './blocked-chat-guard';

function telegramError(code: number): Error & { code: number } {
  return Object.assign(new Error('Forbidden: bot was blocked by the user'), { code });
}

describe('shouldDeactivateChat', () => {
  it('403 + личный чат (положительный id) — да', () => {
    expect(shouldDeactivateChat('12345', telegramError(403))).toBe(true);
  });

  it('403 + группа или канал (отрицательный id, @имя) — нет', () => {
    expect(shouldDeactivateChat('-1001234', telegramError(403))).toBe(false);
    expect(shouldDeactivateChat('@school', telegramError(403))).toBe(false);
  });

  it('400 и 429 в личном чате — нет: это не блокировка', () => {
    expect(shouldDeactivateChat('12345', telegramError(400))).toBe(false);
    expect(shouldDeactivateChat('12345', telegramError(429))).toBe(false);
  });

  it('ошибка без кода Telegram (сеть) — нет', () => {
    expect(shouldDeactivateChat('12345', new Error('ECONNRESET'))).toBe(false);
  });
});

describe('BlockedChatGuard.onSendError', () => {
  function build(deactivate: jest.Mock) {
    return new BlockedChatGuard({
      deactivateTelegramChat: deactivate,
    } as unknown as ChannelConfigService);
  }

  it('403 в личном чате — выключает канал этого чата', async () => {
    const deactivate = jest.fn().mockResolvedValue(undefined);

    await build(deactivate).onSendError('12345', telegramError(403));

    expect(deactivate).toHaveBeenCalledWith('12345');
  });

  it('403 в группе — канал не трогает', async () => {
    const deactivate = jest.fn().mockResolvedValue(undefined);

    await build(deactivate).onSendError('-1001234', telegramError(403));

    expect(deactivate).not.toHaveBeenCalled();
  });

  it('сбой выключения не пробрасывается', async () => {
    const deactivate = jest.fn().mockRejectedValue(new Error('mongo down'));

    await expect(
      build(deactivate).onSendError('12345', telegramError(403)),
    ).resolves.toBeUndefined();
  });
});
