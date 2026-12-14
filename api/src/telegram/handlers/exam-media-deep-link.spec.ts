// Юнит с фейковыми ctx/BotSessionService/BotUserAccessService/ChannelConfigService
// (ветвление, не HTTP/Mongo). Подключение личного чата — ADR-0200.
import { DateTime } from 'luxon';
import type { Context } from 'telegraf';
import type { ChannelConfigService } from '../../channels/channel-config.service';
import type { BotSessionService } from '../bot-session.service';
import type { BotUserAccess, BotUserAccessService } from '../bot-user-access.service';
import {
  handleExamMediaDeepLink,
  TELEGRAM_NOT_LINKED_MESSAGE,
} from './exam-media-deep-link';

const NOW = DateTime.fromISO('2026-12-14T10:00:00Z', { zone: 'utc' });
const TELEGRAM_ID = 555;
const ATTEMPT_ID = 'a'.repeat(24);

function setup(access: BotUserAccess) {
  const replies: string[] = [];
  const ctx = {
    reply: (text: string) => {
      replies.push(text);
      return Promise.resolve();
    },
  } as unknown as Context;
  const startExamMediaWait = jest.fn().mockResolvedValue(undefined);
  const connectPersonalChat = jest.fn().mockResolvedValue({});
  const deps = {
    botSessions: { startExamMediaWait } as unknown as BotSessionService,
    botAccess: {
      resolve: () => Promise.resolve(access),
    } as unknown as BotUserAccessService,
    channelConfig: { connectPersonalChat } as unknown as ChannelConfigService,
  };
  return { ctx, replies, deps, startExamMediaWait, connectPersonalChat };
}

const ACTIVE: BotUserAccess = {
  kind: 'active',
  user: {
    id: 'u1',
    name: 'Ученик',
    telegramId: TELEGRAM_ID,
    roles: [],
    status: 'active',
    studentMode: false,
    teacherMode: false,
  },
};

describe('handleExamMediaDeepLink', () => {
  it('active: подключает личный чат и заводит ожидание видео', async () => {
    const { ctx, deps, startExamMediaWait, connectPersonalChat } = setup(ACTIVE);

    await handleExamMediaDeepLink(ctx, TELEGRAM_ID, ATTEMPT_ID, NOW, deps);

    expect(connectPersonalChat).toHaveBeenCalledWith({
      telegramId: TELEGRAM_ID,
      name: 'Ученик',
      roles: [],
    });
    expect(startExamMediaWait).toHaveBeenCalled();
  });

  it('active: сбой подключения чата не мешает ожиданию видео', async () => {
    const { ctx, deps, startExamMediaWait, connectPersonalChat } = setup(ACTIVE);
    connectPersonalChat.mockRejectedValue(new Error('mongo down'));

    await handleExamMediaDeepLink(ctx, TELEGRAM_ID, ATTEMPT_ID, NOW, deps);

    expect(startExamMediaWait).toHaveBeenCalled();
  });

  it('unknown: отказ, чат не подключается, ожидания нет', async () => {
    const { ctx, replies, deps, startExamMediaWait, connectPersonalChat } = setup({
      kind: 'unknown',
    });

    await handleExamMediaDeepLink(ctx, TELEGRAM_ID, ATTEMPT_ID, NOW, deps);

    expect(replies).toEqual([TELEGRAM_NOT_LINKED_MESSAGE]);
    expect(connectPersonalChat).not.toHaveBeenCalled();
    expect(startExamMediaWait).not.toHaveBeenCalled();
  });

  it('denied: готовый отказ, чат не подключается, ожидания нет', async () => {
    const { ctx, replies, deps, startExamMediaWait, connectPersonalChat } = setup({
      kind: 'denied',
      message: 'Доступ закрыт',
    });

    await handleExamMediaDeepLink(ctx, TELEGRAM_ID, ATTEMPT_ID, NOW, deps);

    expect(replies).toEqual(['Доступ закрыт']);
    expect(connectPersonalChat).not.toHaveBeenCalled();
    expect(startExamMediaWait).not.toHaveBeenCalled();
  });
});
