// Общий хвост входа через Telegram — виджет и OIDC (ADR-0005, ADR-0187): отказ
// заблокированному, отметка входа, сессия и подключение личного чата с ботом.
// Вынесено из обоих сервисов входа: хвост у них был один и тот же, а третий
// шаг (чат) нельзя дописывать в двух местах (ADR-0200; CLAUDE.md «Одна механика —
// один компонент»). Чат подключаем потому, что при входе мы просим у Telegram
// разрешение боту писать человеку (request_access: 'write') — значит, писать ему
// можно и без /start; иначе «работу проверили» не доходило до вошедшего через
// Telegram ученика. Подключение best-effort: вход важнее.
import { Injectable } from '@nestjs/common';
import type { DateTime } from 'luxon';
import { ACCESS_MESSAGE } from '@xuanxue/shared';
import { ChannelConfigService } from '../channels/channel-config.service';
import { connectPersonalChatSafely } from '../channels/connect-personal-chat-safely';
import { ForbiddenError } from '../common/errors';
import { UsersService, type UserLean } from '../users/users.service';
import { AuthService } from './auth.service';

export interface TelegramLoginResult {
  user: UserLean;
  /** Поля `Set-Cookie` сессии — AuthService.issueSession. */
  cookies: string[];
}

@Injectable()
export class TelegramLoginCompletion {
  constructor(
    private readonly usersService: UsersService,
    private readonly authService: AuthService,
    private readonly channelConfig: ChannelConfigService,
  ) {}

  async complete(user: UserLean, now: DateTime): Promise<TelegramLoginResult> {
    if (user.status === 'blocked') throw new ForbiddenError(ACCESS_MESSAGE);

    await this.usersService.touchLogin(user.id, now);
    await connectPersonalChatSafely(this.channelConfig, user);
    const { cookies } = this.authService.issueSession(user.id, now);
    return { user, cookies };
  }
}
