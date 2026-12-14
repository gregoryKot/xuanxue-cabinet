// sendBotActionSafely: что хук охранника (ADR-0200) зовётся только при сбое
// отправки, а результат остаётся прежним (`false`, не исключение).
import type { Logger } from '@nestjs/common';
import type { Telegraf } from 'telegraf';
import type { BlockedChatGuard } from '../channels/blocked-chat-guard';
import { sendBotActionSafely } from './bot-send-safely';

const BOT = {} as unknown as Telegraf;
const LOGGER = { warn: jest.fn() } as unknown as Logger;

function guard(): { guard: BlockedChatGuard; onSendError: jest.Mock } {
  const onSendError = jest.fn().mockResolvedValue(undefined);
  return { guard: { onSendError } as unknown as BlockedChatGuard, onSendError };
}

describe('sendBotActionSafely', () => {
  it('успех — true, охранник не зовётся', async () => {
    const { guard: g, onSendError } = guard();

    const ok = await sendBotActionSafely(
      BOT,
      LOGGER,
      '1',
      'sendMessage',
      () => Promise.resolve(),
      g,
    );

    expect(ok).toBe(true);
    expect(onSendError).not.toHaveBeenCalled();
  });

  it('сбой — false, охранник получает chatId и саму ошибку', async () => {
    const { guard: g, onSendError } = guard();
    const failure = Object.assign(new Error('Forbidden'), { code: 403 });

    const ok = await sendBotActionSafely(
      BOT,
      LOGGER,
      '12345',
      'sendMessage',
      () => Promise.reject(failure),
      g,
    );

    expect(ok).toBe(false);
    expect(onSendError).toHaveBeenCalledWith('12345', failure);
  });

  it('бота нет — false, охранник не зовётся', async () => {
    const { guard: g, onSendError } = guard();

    const ok = await sendBotActionSafely(
      null,
      LOGGER,
      '1',
      'sendMessage',
      () => Promise.resolve(),
      g,
    );

    expect(ok).toBe(false);
    expect(onSendError).not.toHaveBeenCalled();
  });
});
