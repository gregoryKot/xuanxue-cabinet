// Расшифрованный `config` и идемпотентный upsert Telegram-чата — вынесено из
// ChannelsService (CLAUDE.md «Храповики»): нужны не экрану CRUD, а другим
// потребителям — доставкам и боту (ADR-0015, чат сам становится каналом).
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type { ChannelConfig, ChannelDto, ChannelType, UserRole } from '@xuanxue/shared';
import { CHANNEL_LIMITS, CHANNEL_NOT_FOUND_MESSAGE, isStaffRole } from '@xuanxue/shared';
import { NotFoundError } from '../common/errors';
import { encryptSchemaFrom } from '../common/field-policy';
import { assertObjectId } from '../common/object-id';
import { decryptRecord } from '../utils/encryption';
import { assertConfigForType } from './assert-channel-config';
import { CHANNEL_FIELD_POLICY, ChannelRecord } from './channel.schema';
import { findOrReviveChannel } from './find-or-revive-channel';
import { targetOf, toChannelDto, type LeanChannelWithConfig } from './channel.mapper';

const ENCRYPT_SCHEMA = encryptSchemaFrom(CHANNEL_FIELD_POLICY);
const NOT_FOUND_MESSAGE = CHANNEL_NOT_FOUND_MESSAGE;

@Injectable()
export class ChannelConfigService {
  constructor(
    @InjectModel(ChannelRecord.name) private readonly model: Model<ChannelRecord>,
  ) {}

  /** Расшифрованный config для отправки — не DTO, HTTP им не пользуется
   * (ответ идёт только через toChannelDto). Тем же способом его читает
   * ChannelsService.test() и DeliveryRunnerService. `active` — чтобы раннер
   * узнал о выключенном канале в момент отправки, а не только на создании
   * доставок: выключили между планированием и тиком — доставка cancelled,
   * не failed (docs/PLAN.md §6). */
  async readConfig(
    id: string,
  ): Promise<{ type: ChannelType; config: ChannelConfig; active: boolean }> {
    assertObjectId(id, NOT_FOUND_MESSAGE);
    const doc = await this.model.findById(id).lean<LeanChannelWithConfig>();
    if (!doc) throw new NotFoundError(NOT_FOUND_MESSAGE);
    const decrypted = decryptRecord(doc, ENCRYPT_SCHEMA);
    // decryptRecord — общая функция на все схемы (не параметризована по
    // конкретному полю): тип config после расшифровки остаётся `string`, как
    // в схеме, хотя на деле это уже разобранный JSON-объект — приводим явно.
    return {
      type: decrypted.type,
      config: decrypted.config as unknown as ChannelConfig,
      active: decrypted.active,
    };
  }

  /** Найти существующий Telegram-канал по chatId или создать новый —
   * идемпотентно (вызывает бот при my_chat_member, ADR-0015). insert первым,
   * при E11000 от гонки двух одновременных вызовов — читаем (и «оживляем»,
   * если чат раньше был кикнут) уже созданный документ по тому же
   * уникальному индексу (type, target), а не падаем и не создаём второй.
   * Новый канал создаётся без группы (ADR-0195): бот сам занятия никуда не
   * подключает, учитель выбирает группу канала на странице канала — пока её
   * нет, канал ничего не получает, и карточка говорит это красным. */
  async upsertTelegramChat(input: {
    chatId: string;
    title: string;
  }): Promise<ChannelDto> {
    return this.upsertChat(input);
  }

  /** Личный канал ОДНОГО ученика (ADR-0027; зовёт connectPersonalChat, ADR-0200,
   * т.е. /start, вход через Telegram и deep link бота; docs/PLAN.md §11
   * слой 4.7) — тот же идемпотентный upsert, что и у канала школы выше, но
   * разница намеренная: `broadcastEligible: false` (только при создании —
   * см. комментарий в findOrReviveChannel про revive), и группы у личного
   * чата не бывает (ADR-0195). Иначе первый же /start ученика превратил бы его личный чат в
   * получателя рассылок всех занятий школы (нашлось на аудите 2026-09-15:
   * `PersonalChats.chatFor` для ученика всегда отдавал `null`, потому что
   * канал в принципе не заводился, — этот метод и закрывает разрыв). */
  async upsertPersonalTelegramChat(input: {
    chatId: string;
    title: string;
  }): Promise<ChannelDto> {
    return this.upsertChat(input, { broadcastEligible: false });
  }

  /** Единственный шаг «подключить личный чат человека» (ADR-0200): штат — канал
   * школы (получает расписание, ADR-0015), остальные — личный канал без
   * рассылок (ADR-0027). Зовут /start, deep link бота и вход через Telegram:
   * решение «чей это канал» не должно жить в трёх местах. */
  async connectPersonalChat(user: {
    telegramId: number;
    name: string;
    roles: UserRole[];
  }): Promise<ChannelDto> {
    const input = {
      chatId: String(user.telegramId),
      title: `Личные сообщения: ${user.name}`,
    };
    return isStaffRole(user.roles)
      ? this.upsertTelegramChat(input)
      : this.upsertPersonalTelegramChat(input);
  }

  // Общая часть двух upsert-ов: проверка адреса, название по лимиту, insert или
  // revive. `extra` — поля только при создании (личный чат ученика).
  private async upsertChat(
    input: { chatId: string; title: string },
    extra?: Record<string, unknown>,
  ): Promise<ChannelDto> {
    const config: ChannelConfig = { chatId: input.chatId };
    assertConfigForType('telegram', config);
    const target = targetOf('telegram', config);
    const title = input.title.slice(0, CHANNEL_LIMITS.title);
    const { doc } = await findOrReviveChannel(this.model, target, title, config, extra);
    return toChannelDto(doc);
  }

  /** left/kicked (ADR-0015): документ не удаляем — журнал доставок на него
   * ссылается, только выключаем. Идемпотентно — повторный апдейт того же
   * статуса просто ничего не меняет. */
  async deactivateTelegramChat(chatId: string): Promise<void> {
    await this.model.updateOne(
      { type: 'telegram', target: chatId },
      { $set: { active: false } },
    );
  }
}
