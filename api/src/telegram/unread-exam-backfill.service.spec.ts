// Досылка непрочитанных «работу проверили» в новый чат бота (ADR-0201) против
// настоящей Mongo (mongodb-memory-server — CLAUDE.md «Тесты»): отбор строк
// ленты и захват отметки — это запросы, мок их ошибок не поймал бы. Бот —
// фейк (сеть не нужна), всё остальное — настоящее.
// Read-after-write: канал подключён тем же connectPersonalChat, что зовут
// /start и вход через Telegram, а строки записаны тем же writeNotificationRow,
// что пишет InAppExamNotifier.
import type { ConfigService } from '@nestjs/config';
import { DateTime, Settings } from 'luxon';
import type { Connection, Model } from 'mongoose';
import { ChannelConfigService } from '../channels/channel-config.service';
import { ChannelRecord, ChannelSchema } from '../channels/channel.schema';
import { writeNotificationRow } from '../notifications/in-app-staff-write';
import { NotificationPrefsRecord } from '../notifications/notification-prefs.schema';
import { NotificationPrefsService } from '../notifications/notification-prefs.service';
import {
  NotificationRecord,
  NotificationSchema,
} from '../notifications/notification.schema';
import { openMemoryMongo, type MemoryMongo } from '../test-support/mongo-memory';
import { UserRecord, UserSchema } from '../users/user.schema';
import { UsersService } from '../users/users.service';
import { PersonalChats } from './personal-chats';
import type { TelegramBotService } from './telegram-bot.service';
import { UnreadExamBackfillService } from './unread-exam-backfill.service';

const BEFORE = new Date('2026-12-10T10:00:00Z');
const CONNECTED = DateTime.fromISO('2026-12-12T10:00:00Z', { zone: 'utc' });
const PUBLIC_URL = 'https://xuanxue.su';

describe('UnreadExamBackfillService', () => {
  let memory: MemoryMongo;
  let connection: Connection;
  let userModel: Model<UserRecord>;
  let channelModel: Model<ChannelRecord>;
  let notificationModel: Model<NotificationRecord>;
  let prefs: NotificationPrefsService;
  let channelConfig: ChannelConfigService;
  let sendMessage: jest.Mock;
  let service: UnreadExamBackfillService;

  beforeAll(async () => {
    memory = await openMemoryMongo();
    connection = memory.connection;
    userModel = connection.model<UserRecord>(UserRecord.name, UserSchema);
    channelModel = connection.model<ChannelRecord>(ChannelRecord.name, ChannelSchema);
    notificationModel = connection.model<NotificationRecord>(
      NotificationRecord.name,
      NotificationSchema,
    );
    prefs = new NotificationPrefsService(
      connection.model<NotificationPrefsRecord>(NotificationPrefsRecord.name),
    );
    channelConfig = new ChannelConfigService(channelModel);
    const usersService = new UsersService(userModel);
    sendMessage = jest.fn();
    service = new UnreadExamBackfillService(
      channelModel,
      notificationModel,
      usersService,
      new PersonalChats(usersService, channelModel, prefs),
      { sendMessage } as unknown as TelegramBotService,
      { get: () => PUBLIC_URL } as unknown as ConfigService,
    );
  }, 60_000);

  afterAll(async () => {
    await memory.stop();
  });

  beforeEach(() => {
    sendMessage.mockReset().mockResolvedValue(true);
    Settings.now = () => CONNECTED.toMillis();
  });

  afterEach(async () => {
    Settings.now = () => Date.now();
    await Promise.all([
      userModel.deleteMany({}),
      channelModel.deleteMany({}),
      notificationModel.deleteMany({}),
    ]);
  });

  async function student(telegramId: number): Promise<string> {
    const user = await userModel.create({ name: 'Анна', telegramId, roles: [] });
    return user._id.toString();
  }

  /** Строка ленты, записанная «в прошлом» (`updatedAt` задан руками). */
  async function grade(
    userId: string,
    attemptId: string,
    overrides: { updatedAt?: Date; readAt?: Date | null } = {},
  ): Promise<void> {
    await writeNotificationRow(notificationModel, {
      userId,
      kind: 'exam_result',
      examId: 'e1',
      examTitle: `Форма ${attemptId}`,
      attemptId,
      outcome: 'passed',
    });
    await notificationModel.updateOne(
      { userId, attemptId },
      {
        $set: {
          updatedAt: overrides.updatedAt ?? BEFORE,
          readAt: overrides.readAt ?? null,
        },
      },
      { timestamps: false },
    );
  }

  async function connect(telegramId: number): Promise<void> {
    await channelConfig.connectPersonalChat({ telegramId, name: 'Анна', roles: [] });
  }

  it('досылает непрочитанные, записанные до подключения, одним сообщением', async () => {
    const userId = await student(5001);
    await grade(userId, 'a1');
    await grade(userId, 'a2');
    await connect(5001);

    expect(await service.backfill()).toEqual({ sent: 2 });

    expect(sendMessage).toHaveBeenCalledTimes(1);
    const [chatId, text] = sendMessage.mock.calls[0] as [string, string];
    expect(chatId).toBe('5001');
    expect(text).toContain('«Форма a1» — Экзамен сдан.');
    expect(text).toContain('«Форма a2» — Экзамен сдан.');
    expect(text).toContain(`Кабинет: ${PUBLIC_URL}`);
  });

  it('не досылает прочитанные, созданные после подключения, другого вида и чужие', async () => {
    const userId = await student(5001);
    const otherId = await student(5002);
    await grade(userId, 'read', { readAt: BEFORE });
    await grade(userId, 'after', { updatedAt: new Date('2026-12-13T10:00:00Z') });
    await grade(otherId, 'foreign');
    await grade(userId, 'mine');
    await notificationModel.updateOne(
      { attemptId: 'mine' },
      { $set: { dismissedAt: BEFORE } },
      { timestamps: false },
    );
    await writeNotificationRow(notificationModel, {
      userId,
      kind: 'attempt_submitted',
      examId: 'e1',
      examTitle: 'Другой вид',
      attemptId: 'other-kind',
    });
    await connect(5001);

    expect(await service.backfill()).toEqual({ sent: 0 });
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it('второй тик ничего не шлёт: захват отметки до отправки', async () => {
    const userId = await student(5001);
    await grade(userId, 'a1');
    await connect(5001);

    await service.backfill();
    await service.backfill();

    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it('оживление неактивного канала снова включает досылку, повторный upsert активного — нет', async () => {
    const userId = await student(5001);
    await connect(5001);
    await service.backfill();

    await connect(5001);
    expect((await channelModel.findOne({ target: '5001' }))?.connectedAt).toEqual(
      CONNECTED.toJSDate(),
    );
    Settings.now = () => CONNECTED.plus({ days: 1 }).toMillis();
    await connect(5001);
    await grade(userId, 'a1', { updatedAt: CONNECTED.plus({ hours: 5 }).toJSDate() });
    expect(await service.backfill()).toEqual({ sent: 0 });

    await channelModel.updateOne({ target: '5001' }, { $set: { active: false } });
    Settings.now = () => CONNECTED.plus({ days: 2 }).toMillis();
    await connect(5001);

    expect(await service.backfill()).toEqual({ sent: 1 });
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it('канал без connectedAt (форма миграции 0031): момент подключения — createdAt', async () => {
    const userId = await student(5001);
    await grade(userId, 'a1', { updatedAt: new Date('2000-01-01T00:00:00Z') });
    await channelModel.collection.insertOne({
      type: 'telegram',
      title: 'x',
      config: '{}',
      target: '5001',
      active: true,
      broadcastEligible: false,
      createdAt: new Date('2026-12-12T10:00:00Z'),
      updatedAt: new Date('2026-12-12T10:00:00Z'),
    });

    expect(await service.backfill()).toEqual({ sent: 1 });
  });

  it('вид выключен: ничего не шлём, но подключение уже захвачено', async () => {
    const userId = await student(5001);
    await grade(userId, 'a1');
    await connect(5001);
    await prefs.set(userId, 'exam_result', false);

    expect(await service.backfill()).toEqual({ sent: 0 });
    await prefs.set(userId, 'exam_result', true);

    expect(await service.backfill()).toEqual({ sent: 0 });
    expect(sendMessage).not.toHaveBeenCalled();
    expect((await channelModel.findOne({ target: '5001' }))?.unreadBackfilledAt).toEqual(
      CONNECTED.toJSDate(),
    );
  });

  it('больше лимита списка — «И ещё N»', async () => {
    const userId = await student(5001);
    for (let i = 0; i < 23; i += 1) await grade(userId, `a${i}`);
    await connect(5001);

    expect(await service.backfill()).toEqual({ sent: 20 });

    const text = (sendMessage.mock.calls[0] as [string, string])[1];
    expect(text).toContain('И ещё 3.');
  });

  it('нет человека с таким Telegram — подключение захвачено, ничего не шлём', async () => {
    await connect(5009);

    expect(await service.backfill()).toEqual({ sent: 0 });
    expect(sendMessage).not.toHaveBeenCalled();
    expect(await service.backfill()).toEqual({ sent: 0 });
  });

  it('Telegram не принял сообщение — досланным не считаем и не повторяем', async () => {
    const userId = await student(5001);
    await grade(userId, 'a1');
    await connect(5001);
    sendMessage.mockResolvedValue(false);

    expect(await service.backfill()).toEqual({ sent: 0 });
    expect(await service.backfill()).toEqual({ sent: 0 });
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it('сбой у одного канала не мешает досылке другим', async () => {
    for (const telegramId of [5001, 5002]) {
      await grade(await student(telegramId), `a${telegramId}`);
      await connect(telegramId);
    }
    sendMessage.mockImplementation((chatId: string) =>
      chatId === '5001' ? Promise.reject(new Error('сеть')) : Promise.resolve(true),
    );

    expect(await service.backfill()).toEqual({ sent: 1 });
    expect(sendMessage).toHaveBeenCalledTimes(2);
  });
});
