// Только разбор ошибок вставки: что пишется в базу, проверяют спеки рассылок.
import { Types, type Model } from 'mongoose';
import type { DeliveryRecord } from '../deliveries/delivery.schema';
import { insertDeliveries } from './broadcast-deliveries.insert';

describe('insertDeliveries', () => {
  it('сбой базы, не дубль, пробрасывается: тихо терять доставку нельзя', async () => {
    const model = {
      insertMany: jest.fn().mockRejectedValue(new Error('mongo моргнул')),
    } as unknown as Model<DeliveryRecord>;

    await expect(
      insertDeliveries(model, new Types.ObjectId(), [new Types.ObjectId()]),
    ).rejects.toThrow('mongo моргнул');
  });
});
