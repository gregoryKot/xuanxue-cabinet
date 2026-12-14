// Подключение личного чата (ADR-0200) против настоящей Mongo
// (mongodb-memory-server — CLAUDE.md «Тесты»): read-after-write — подключили
// и сразу нашли тем же путём, которым бот ищет адресата уведомления
// (PersonalChats.chatFor). Баг с прода: ученик вошёл через Telegram, учитель
// проверил работу, «работу проверили» не пришло — канала не было нигде,
// кроме /start.
import type { Connection, Model } from 'mongoose';
import { NotificationPrefsRecord } from '../notifications/notification-prefs.schema';
import { NotificationPrefsService } from '../notifications/notification-prefs.service';
import { PersonalChats } from '../telegram/personal-chats';
import { openMemoryMongo, type MemoryMongo } from '../test-support/mongo-memory';
import { UserRecord, UserSchema } from '../users/user.schema';
import { UsersService } from '../users/users.service';
import { ChannelConfigService } from './channel-config.service';
import { ChannelRecord, ChannelSchema } from './channel.schema';
import { connectPersonalChatSafely } from './connect-personal-chat-safely';

describe('подключение личного чата', () => {
  let memory: MemoryMongo;
  let connection: Connection;
  let userModel: Model<UserRecord>;
  let channelModel: Model<ChannelRecord>;
  let channelConfig: ChannelConfigService;
  let personalChats: PersonalChats;

  beforeAll(async () => {
    memory = await openMemoryMongo();
    connection = memory.connection;
    userModel = connection.model<UserRecord>(UserRecord.name, UserSchema);
    channelModel = connection.model<ChannelRecord>(ChannelRecord.name, ChannelSchema);
    await channelModel.syncIndexes();
    channelConfig = new ChannelConfigService(channelModel);
    personalChats = new PersonalChats(
      new UsersService(userModel),
      channelModel,
      new NotificationPrefsService(
        connection.model<NotificationPrefsRecord>(NotificationPrefsRecord.name),
      ),
    );
  }, 60_000);

  afterAll(async () => {
    await memory.stop();
  });

  afterEach(async () => {
    await Promise.all([userModel.deleteMany({}), channelModel.deleteMany({})]);
  });

  it('ученик: после подключения chatFor находит личный чат, канал не для рассылок', async () => {
    const user = await userModel.create({ name: 'Анна', telegramId: 5001, roles: [] });

    await channelConfig.connectPersonalChat({
      telegramId: 5001,
      name: 'Анна',
      roles: [],
    });

    const chat = await personalChats.chatFor(user._id.toString(), 'exam_result');
    expect(chat?.chatId).toBe('5001');
    const channel = await channelModel.findOne({ target: '5001' }).lean();
    expect(channel?.broadcastEligible).toBe(false);
    expect(channel?.active).toBe(true);
  });

  it('штат: канал школы (получает рассылку), повторное подключение не плодит дубль', async () => {
    await channelConfig.connectPersonalChat({
      telegramId: 5002,
      name: 'Мария',
      roles: ['teacher'],
    });
    await channelConfig.connectPersonalChat({
      telegramId: 5002,
      name: 'Мария',
      roles: ['teacher'],
    });

    const channels = await channelModel.find({ target: '5002' }).lean();
    expect(channels).toHaveLength(1);
    expect(channels[0]?.broadcastEligible).toBe(true);
  });

  it('connectPersonalChatSafely: сбой Mongo не бросает, без telegramId ничего не создаёт', async () => {
    const broken = {
      connectPersonalChat: () => Promise.reject(new Error('mongo down 5003')),
    } as unknown as ChannelConfigService;

    await expect(
      connectPersonalChatSafely(broken, { telegramId: 5003, name: 'А', roles: [] }),
    ).resolves.toBeUndefined();

    await connectPersonalChatSafely(channelConfig, { name: 'Без телеграма', roles: [] });
    expect(await channelModel.countDocuments({})).toBe(0);
  });
});
