// Шаг тика «непрочитанные „работу проверили“ — в бот» (ADR-0201). Пока личного
// чата не было, `exam_result` в Telegram не уходил, но в ленту кабинета
// записывался (InAppExamNotifier). Когда чат появился (connectedAt канала:
// создание или оживление, у старых — createdAt), человеку одним сообщением
// уходят те из этих строк, что он не прочитал и что были записаны ДО
// подключения. Остальные виды не досылаются.
//
// At-most-once: отметку `unreadBackfilledAt` ставит условный updateOne ДО
// отправки — второй тик и второй инстанс не захватят то же подключение и не
// пришлют дубль. Цена: если отправка упала, повтора не будет (лучше не
// дослать, чем прислать дважды; сбой — `error` в логе). Логи без ПДн: только
// channelId и число работ.
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { DateTime } from 'luxon';
import type { Model, Types } from 'mongoose';
import { ChannelRecord } from '../channels/channel.schema';
import { errorMessage } from '../common/error-info';
import {
  toUnreadExamItem,
  unreadExamFilter,
  UNREAD_EXAM_LIST_LIMIT,
} from './unread-exam-queries';
import { examBackfillMessage } from './exam-backfill-message';
import { NotificationRecord } from '../notifications/notification.schema';
import type { RawLeanNotification } from '../notifications/notification.mapper';
import { UsersService } from '../users/users.service';
import { PersonalChats } from './personal-chats';
import { TelegramBotService } from './telegram-bot.service';

// Каналов за тик: захваченные выпадают из выборки, остальные подхватит
// следующая минута — «дай всё» запрещено (CLAUDE.md «API»).
const CHANNELS_PER_TICK = 50;
const NEVER = DateTime.fromMillis(0).toJSDate();
// Личный чат человека — положительный числовой chatId; группы и каналы
// (отрицательные, `@имя`) досылки не ждут.
const PERSONAL_TARGET = /^[0-9]+$/;

interface DueChannel {
  _id: Types.ObjectId;
  target: string;
  connectedAt?: Date;
  createdAt: Date;
}

// Досылка нужна, если отметки нет или она старше момента подключения.
const dueExpr = (connectedAt: unknown) => ({
  $lt: [{ $ifNull: ['$unreadBackfilledAt', NEVER] }, connectedAt],
});

@Injectable()
export class UnreadExamBackfillService {
  private readonly logger = new Logger(UnreadExamBackfillService.name);

  constructor(
    @InjectModel(ChannelRecord.name) private readonly channelModel: Model<ChannelRecord>,
    @InjectModel(NotificationRecord.name)
    private readonly notificationModel: Model<NotificationRecord>,
    private readonly usersService: UsersService,
    private readonly personalChats: PersonalChats,
    private readonly bot: TelegramBotService,
    private readonly config: ConfigService,
  ) {}

  async backfill(): Promise<{ sent: number }> {
    const channels = await this.channelModel
      .find(
        {
          type: 'telegram',
          active: true,
          target: { $regex: PERSONAL_TARGET },
          $expr: dueExpr({ $ifNull: ['$connectedAt', '$createdAt'] }),
        },
        { target: 1, connectedAt: 1, createdAt: 1 },
      )
      .limit(CHANNELS_PER_TICK)
      .lean<DueChannel[]>();
    let sent = 0;
    for (const channel of channels) {
      try {
        sent += await this.backfillChannel(channel);
      } catch (err) {
        // Захват уже стоит — повтора не будет (шапка файла), поэтому error.
        this.logger.error(`exam.backfill: досылка не удалась: ${errorMessage(err)}`, {
          channelId: String(channel._id),
        });
      }
    }
    return { sent };
  }

  private async backfillChannel(channel: DueChannel): Promise<number> {
    const connectedAt = channel.connectedAt ?? channel.createdAt;
    const captured = await this.channelModel.updateOne(
      { _id: channel._id, active: true, $expr: dueExpr(connectedAt) },
      { $set: { unreadBackfilledAt: connectedAt } },
    );
    if (captured.modifiedCount === 0) return 0;

    const user = await this.usersService.findByTelegramId(Number(channel.target));
    if (!user) return 0;
    // Заодно проверка статуса и включённого вида (у штата exam_result выключен).
    const chat = await this.personalChats.chatFor(user.id, 'exam_result');
    if (!chat) return 0;

    const filter = unreadExamFilter(user.id, connectedAt);
    const [rows, total] = await Promise.all([
      this.notificationModel
        .find(filter)
        .sort({ updatedAt: 1 })
        .limit(UNREAD_EXAM_LIST_LIMIT)
        .lean<RawLeanNotification[]>(),
      this.notificationModel.countDocuments(filter),
    ]);
    if (rows.length === 0) return 0;

    const text = examBackfillMessage(
      rows.flatMap((row) => toUnreadExamItem(row) ?? []),
      Math.max(0, total - rows.length),
      this.config.get<string>('PUBLIC_URL'),
    );
    if (await this.bot.sendMessage(chat.chatId, text)) return rows.length;
    this.logger.error('exam.backfill: сообщение не доставлено', {
      channelId: String(channel._id),
    });
    return 0;
  }
}
