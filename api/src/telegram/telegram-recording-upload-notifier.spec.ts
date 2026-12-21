// Плечо Telegram у итога загрузки записи (ADR-0210): чат и вид уведомления решает
// PersonalChats (мок — его контракт `chatFor` описан в personal-chats.chat-for.spec.ts), бот —
// фейк, сети нет.
import type { ConfigService } from '@nestjs/config';
import type { PersonalChat, PersonalChats } from './personal-chats';
import { TelegramRecordingUploadNotifier } from './telegram-recording-upload-notifier';
import type { TelegramBotService } from './telegram-bot.service';

const TARGET = { userId: 'u1', lessonId: 'l1', label: 'Тайцзи, вт 19:00' };
const CHAT: PersonalChat = { chatId: '777', userId: 'u1', name: 'Дима' };

function build(chat: PersonalChat | null, delivered = true, publicUrl?: string) {
  const chatFor = jest.fn().mockResolvedValue(chat);
  const sendMessage = jest.fn().mockResolvedValue(delivered);
  const notifier = new TelegramRecordingUploadNotifier(
    { chatFor } as unknown as PersonalChats,
    { sendMessage } as unknown as TelegramBotService,
    { get: () => publicUrl } as unknown as ConfigService,
  );
  return { notifier, chatFor, sendMessage };
}

describe('TelegramRecordingUploadNotifier', () => {
  it('hasChat: спрашивает вид «Напоминание про запись», не заводит своего', async () => {
    const { notifier, chatFor } = build(CHAT);

    await expect(notifier.hasChat('u1')).resolves.toBe(true);
    expect(chatFor).toHaveBeenCalledWith('u1', 'recording_request');
  });

  it('hasChat: чата или вида нет — false', async () => {
    await expect(build(null).notifier.hasChat('u1')).resolves.toBe(false);
  });

  it('notifyReady: шлёт текст в личный чат учителя', async () => {
    const { notifier, sendMessage } = build(CHAT);

    await expect(notifier.notifyReady(TARGET, false)).resolves.toBe(true);
    expect(sendMessage).toHaveBeenCalledWith(
      '777',
      'Запись «Тайцзи, вт 19:00» загружена. Ученики уже видят её в «Записях занятий».',
    );
  });

  it('notifyStalled: текст с процентом и ссылкой на занятие', async () => {
    const { notifier, sendMessage } = build(CHAT, true, 'https://xuanxue.su');

    await notifier.notifyStalled(TARGET, 62);

    expect(sendMessage).toHaveBeenCalledWith(
      '777',
      expect.stringContaining('остановилась на 62 %'),
    );
    expect(sendMessage).toHaveBeenCalledWith(
      '777',
      expect.stringContaining('https://xuanxue.su/planning/l1'),
    );
  });

  it('нет чата — не шлёт и отвечает false', async () => {
    const { notifier, sendMessage } = build(null);

    await expect(notifier.notifyReady(TARGET, false)).resolves.toBe(false);
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it('Telegram не доставил (сбой или 403) — false', async () => {
    const { notifier } = build(CHAT, false);

    await expect(notifier.notifyStalled(TARGET, 10)).resolves.toBe(false);
  });
});
