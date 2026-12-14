// Личный чат с ботом для тех, кто уже входил через Telegram (ADR-0200). До
// этого канал заводился только по /start, поэтому ученик, который вошёл на сайт
// через Telegram (и тем самым дал боту право ему писать), оставался без канала:
// «работу проверили» не приходило, а кабинет считал бота неподключённым.
// Теперь канал заводится при входе; эта миграция подключает уже существующих.
//
// Правила.
// (а) Берём `status: 'active'` с `telegramId` (поле схемы — Number). blocked и люди без
//     Telegram не трогаются.
// (б) Если в `channels` есть ЛЮБОЙ документ `telegram` с таким адресом — пропуск,
//     в том числе неактивный: его выключил либо 403 («бот заблокирован»), либо
//     выгнали бота, и оживлять такой канал без /start нельзя.
// (в) Канал той же формы, что создаёт findOrReviveChannel: штат — как
//     upsertTelegramChat, ученик — `broadcastEligible: false` (ADR-0027); `config`
//     шифруется тем же encryptRecord по CHANNEL_FIELD_POLICY; поля, которые иначе
//     поставил бы Mongoose (`groupIds`, времена), пишем сами — миграция идёт
//     мимо схемы.
// Тем, кто разрешения писать при входе не дал, первая же неудачная отправка
// выключит канал (BlockedChatGuard). Идемпотентна: повторный прогон видит
// созданные каналы и ничего не делает; гонка с входом — E11000 — пропуск.
// Expand → contract: старый код про такие каналы не знает и просто их читает.
import { DateTime } from 'luxon';
import type { mongo } from 'mongoose';
import { CHANNEL_LIMITS, isStaffRole, type UserRole } from '@xuanxue/shared';
import { CHANNEL_FIELD_POLICY } from '../channels/channel.schema';
import { encryptSchemaFrom } from '../common/field-policy';
import { isDuplicateKeyError } from '../common/mongo-error-codes';
import { encryptRecord } from '../utils/encryption';

type Db = mongo.Db;

const USERS = 'users';
const CHANNELS = 'channels';
const ENCRYPT_SCHEMA = encryptSchemaFrom(CHANNEL_FIELD_POLICY);

interface TelegramUser {
  name: string;
  telegramId: number; // $exists: у человека без Telegram поля нет вовсе (partial-индекс)
  roles?: UserRole[];
}

export const personalChatsForTelegramUsers = {
  id: '0031-personal-chats-for-telegram-users',
  async up(db: Db): Promise<string[]> {
    const channels = db.collection(CHANNELS);
    let created = 0;
    let skipped = 0;

    const users = db
      .collection<TelegramUser>(USERS)
      .find({ status: 'active', telegramId: { $exists: true } });
    for await (const user of users) {
      const target = String(user.telegramId);
      if (
        await channels.findOne({ type: 'telegram', target }, { projection: { _id: 1 } })
      ) {
        skipped += 1;
        continue;
      }
      const now = DateTime.utc().toJSDate();
      const doc = encryptRecord(
        {
          type: 'telegram',
          title: `Личные сообщения: ${user.name}`.slice(0, CHANNEL_LIMITS.title),
          config: { chatId: target },
          target,
          active: true,
          broadcastEligible: isStaffRole(user.roles ?? []),
          groupIds: [],
          createdAt: now,
          updatedAt: now,
        },
        ENCRYPT_SCHEMA,
      );
      try {
        await channels.insertOne(doc);
        created += 1;
      } catch (err) {
        if (!isDuplicateKeyError(err)) throw err;
        skipped += 1;
      }
    }

    return [
      `личных чатов подключено: ${created}`,
      `пропущено (канал уже есть): ${skipped}`,
    ];
  },
};
