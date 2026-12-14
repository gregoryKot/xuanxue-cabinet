// Миграция 0031 (ADR-0200) против настоящей Mongo. Людей кладём коллекцией
// напрямую, как они лежат на проде; результат читаем тем же путём, которым его
// читает бот: PersonalChats.chatFor и ChannelConfigService.readConfig
// (read-after-write — расшифровка `config` настоящим сервисом).
import type { Connection, Model } from 'mongoose';
import { ChannelConfigService } from '../channels/channel-config.service';
import { ChannelRecord, ChannelSchema } from '../channels/channel.schema';
import { NotificationPrefsRecord } from '../notifications/notification-prefs.schema';
import { NotificationPrefsService } from '../notifications/notification-prefs.service';
import { PersonalChats } from '../telegram/personal-chats';
import { openMemoryMongo, type MemoryMongo } from '../test-support/mongo-memory';
import { UserRecord, UserSchema } from '../users/user.schema';
import { UsersService } from '../users/users.service';
import { personalChatsForTelegramUsers } from './0031-personal-chats-for-telegram-users.migration';

describe('Миграция 0031-personal-chats-for-telegram-users', () => {
  let memory: MemoryMongo;
  let connection: Connection;
  let users: Model<UserRecord>;
  let channels: Model<ChannelRecord>;

  function db() {
    if (!connection.db) throw new Error('тестовое соединение с БД ещё не готово');
    return connection.db;
  }

  beforeAll(async () => {
    memory = await openMemoryMongo();
    connection = memory.connection;
    users = connection.model<UserRecord>(UserRecord.name, UserSchema);
    channels = connection.model<ChannelRecord>(ChannelRecord.name, ChannelSchema);
    await channels.syncIndexes();
  }, 60_000);

  afterAll(async () => {
    await memory.stop();
  });

  beforeEach(async () => {
    await Promise.all([users.deleteMany({}), channels.deleteMany({})]);
  });

  it('active-ученик без канала получает личный канал, не для рассылок; chatFor его находит', async () => {
    const student = await users.create({ name: 'Анна', telegramId: 7001, roles: [] });

    const report = await personalChatsForTelegramUsers.up(db());

    expect(report).toEqual([
      'личных чатов подключено: 1',
      'пропущено (канал уже есть): 0',
    ]);
    const personalChats = new PersonalChats(
      new UsersService(users),
      channels,
      new NotificationPrefsService(
        connection.model<NotificationPrefsRecord>(NotificationPrefsRecord.name),
      ),
    );
    const chat = await personalChats.chatFor(student._id.toString(), 'exam_result');
    expect(chat?.chatId).toBe('7001');
    const channel = await channels.findOne({ target: '7001' }).lean();
    expect(channel).toMatchObject({
      type: 'telegram',
      title: 'Личные сообщения: Анна',
      active: true,
      broadcastEligible: false,
      groupIds: [],
    });
    const raw = await db().collection('channels').findOne({ target: '7001' });
    expect(raw?.createdAt).toBeInstanceOf(Date);
  });

  it('штат получает канал школы (broadcastEligible: true), config зашифрован и читается сервисом', async () => {
    await users.create({ name: 'Мария', telegramId: 7002, roles: ['teacher'] });

    await personalChatsForTelegramUsers.up(db());

    const raw = await db().collection('channels').findOne({ target: '7002' });
    expect(raw?.broadcastEligible).toBe(true);
    expect(typeof raw?.config).toBe('string');
    expect(raw?.config).not.toContain('7002');
    const { config } = await new ChannelConfigService(channels).readConfig(
      String(raw?._id),
    );
    expect(config).toEqual({ chatId: '7002' });
  });

  it('неактивный канал не оживляет и не дублирует (человек заблокировал бота)', async () => {
    await users.create({ name: 'Борис', telegramId: 7003, roles: [] });
    await new ChannelConfigService(channels).upsertPersonalTelegramChat({
      chatId: '7003',
      title: 'Личные сообщения: Борис',
    });
    await new ChannelConfigService(channels).deactivateTelegramChat('7003');

    const report = await personalChatsForTelegramUsers.up(db());

    expect(report[1]).toBe('пропущено (канал уже есть): 1');
    const all = await channels.find({ target: '7003' }).lean();
    expect(all).toHaveLength(1);
    expect(all[0]?.active).toBe(false);
  });

  it('blocked и люди без telegramId не получают канал', async () => {
    await users.create({
      name: 'Заблокирован',
      telegramId: 7004,
      roles: [],
      status: 'blocked',
    });
    await users.create({ name: 'Почтовый', email: 'a@example.com', roles: [] });

    await personalChatsForTelegramUsers.up(db());

    expect(await channels.countDocuments({})).toBe(0);
  });

  it('повторный прогон ничего не создаёт', async () => {
    await users.create({ name: 'Анна', telegramId: 7005, roles: [] });
    await personalChatsForTelegramUsers.up(db());

    const report = await personalChatsForTelegramUsers.up(db());

    expect(report).toEqual([
      'личных чатов подключено: 0',
      'пропущено (канал уже есть): 1',
    ]);
    expect(await channels.countDocuments({})).toBe(1);
  });
});
