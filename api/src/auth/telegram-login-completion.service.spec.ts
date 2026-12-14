// Общий хвост входа через Telegram — без Mongo: что зовётся и в каком случае
// (ADR-0200). Сам выбор канала проверяет channels/connect-personal-chat.spec.ts.
import { DateTime } from 'luxon';
import { ForbiddenError } from '../common/errors';
import type { ChannelConfigService } from '../channels/channel-config.service';
import type { UserLean, UsersService } from '../users/users.service';
import type { AuthService } from './auth.service';
import { TelegramLoginCompletion } from './telegram-login-completion.service';

const NOW = DateTime.fromISO('2026-12-14T10:00:00Z', { zone: 'utc' });

const USER: UserLean = {
  id: 'u1',
  name: 'Анна',
  telegramId: 42,
  roles: [],
  status: 'active',
  studentMode: false,
  teacherMode: false,
};

function build(connect: jest.Mock = jest.fn().mockResolvedValue({})) {
  const touchLogin = jest.fn().mockResolvedValue(undefined);
  const issueSession = jest.fn().mockReturnValue({ token: 't', cookies: ['s=1'] });
  const completion = new TelegramLoginCompletion(
    { touchLogin } as unknown as UsersService,
    { issueSession } as unknown as AuthService,
    { connectPersonalChat: connect } as unknown as ChannelConfigService,
  );
  return { completion, connect, touchLogin, issueSession };
}

describe('TelegramLoginCompletion.complete', () => {
  it('active: отмечает вход, подключает личный чат, выдаёт сессию', async () => {
    const { completion, connect, touchLogin } = build();

    const result = await completion.complete(USER, NOW);

    expect(result).toEqual({ user: USER, cookies: ['s=1'] });
    expect(touchLogin).toHaveBeenCalledWith('u1', NOW);
    expect(connect).toHaveBeenCalledWith({ telegramId: 42, name: 'Анна', roles: [] });
  });

  it('сбой подключения чата не роняет вход', async () => {
    const { completion } = build(jest.fn().mockRejectedValue(new Error('mongo down')));

    const result = await completion.complete(USER, NOW);

    expect(result.cookies).toEqual(['s=1']);
  });

  it('blocked: Forbidden, ни отметки входа, ни чата, ни сессии', async () => {
    const { completion, connect, touchLogin, issueSession } = build();

    await expect(
      completion.complete({ ...USER, status: 'blocked' }, NOW),
    ).rejects.toBeInstanceOf(ForbiddenError);

    expect(connect).not.toHaveBeenCalled();
    expect(touchLogin).not.toHaveBeenCalled();
    expect(issueSession).not.toHaveBeenCalled();
  });
});
