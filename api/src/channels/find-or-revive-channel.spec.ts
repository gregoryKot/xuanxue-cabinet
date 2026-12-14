// connectedAt канала (ADR-0201) против настоящей Mongo: поле ставится при
// создании и оживлении неактивного, активный канал его не двигает.
import { DateTime, Settings } from 'luxon';
import type { Connection, Model } from 'mongoose';
import { openMemoryMongo, type MemoryMongo } from '../test-support/mongo-memory';
import { ChannelRecord, ChannelSchema } from './channel.schema';
import { findOrReviveChannel } from './find-or-revive-channel';

const T1 = DateTime.fromISO('2026-12-12T10:00:00Z', { zone: 'utc' });
const T2 = T1.plus({ days: 1 });

describe('findOrReviveChannel: connectedAt', () => {
  let memory: MemoryMongo;
  let connection: Connection;
  let model: Model<ChannelRecord>;

  beforeAll(async () => {
    memory = await openMemoryMongo();
    connection = memory.connection;
    model = connection.model<ChannelRecord>(ChannelRecord.name, ChannelSchema);
  }, 60_000);

  afterAll(async () => {
    await memory.stop();
  });

  afterEach(async () => {
    Settings.now = () => Date.now();
    await model.deleteMany({});
  });

  const open = () => findOrReviveChannel(model, '5001', 'Чат', { chatId: '5001' });
  const connectedAt = async () => (await model.findOne({ target: '5001' }))?.connectedAt;

  it('создание ставит connectedAt', async () => {
    Settings.now = () => T1.toMillis();
    await open();

    expect(await connectedAt()).toEqual(T1.toJSDate());
  });

  it('повтор у активного канала момент не двигает', async () => {
    Settings.now = () => T1.toMillis();
    await open();
    Settings.now = () => T2.toMillis();
    const { created } = await open();

    expect(created).toBe(false);
    expect(await connectedAt()).toEqual(T1.toJSDate());
  });

  it('оживление неактивного двигает connectedAt и включает канал', async () => {
    Settings.now = () => T1.toMillis();
    await open();
    await model.updateOne({ target: '5001' }, { $set: { active: false } });
    Settings.now = () => T2.toMillis();
    await open();

    const doc = await model.findOne({ target: '5001' });
    expect(doc?.active).toBe(true);
    expect(doc?.connectedAt).toEqual(T2.toJSDate());
  });
});
