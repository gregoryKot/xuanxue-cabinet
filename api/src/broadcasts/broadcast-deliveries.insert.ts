// Доставки рассылки — вынесено из broadcast.inserts.ts (файл-храповик, CLAUDE.md):
// достраивает их и обычная вставка, и повтор записи только-файлом (ADR-0212).
import type { Model, Types } from 'mongoose';
import { isDuplicateKeyBulkError } from '../common/mongo-error-codes';
import type { DeliveryRecord } from '../deliveries/delivery.schema';

/** Повтор безопасен: уникальный (broadcastId, channelId) оставляет уже созданные. */
export async function insertDeliveries(
  deliveryModel: Model<DeliveryRecord>,
  broadcastId: Types.ObjectId,
  channelIds: Types.ObjectId[],
  nextAttemptAt?: Date,
): Promise<void> {
  const deliveries = channelIds.map((channelId) => ({
    broadcastId,
    channelId,
    ...(nextAttemptAt ? { nextAttemptAt } : {}),
  }));
  try {
    await deliveryModel.insertMany(deliveries, { ordered: false });
  } catch (err) {
    if (!isDuplicateKeyBulkError(err)) throw err;
  }
}
