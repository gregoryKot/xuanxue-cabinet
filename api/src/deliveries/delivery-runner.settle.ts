// Запись исхода доставки: статус, уведомление учителю при окончательном сбое,
// пересчёт статуса рассылки. Вынесено из delivery-runner.service.ts (файл-лимит,
// CLAUDE.md «Храповики»), потому что путей два — обычный исход адаптера и
// сбой вне адаптера (settleCrash), и оба обязаны закончиться одинаково.
import type { DateTime } from 'luxon';
import type { Model } from 'mongoose';
import type { BroadcastRecord } from '../broadcasts/broadcast.schema';
import { nextDeliveryOutcome, type DeliveryOutcome } from './delivery-runner.outcome';
import { applyOutcome, type ClaimedDelivery } from './delivery-runner.queries';
import { refreshBroadcastStatus } from './delivery-runner.status';
import type { DeliveryRecord } from './delivery.schema';
import type { TeacherNotifier } from './teacher-notifier';

// Текст исключения учителю не показываем (CLAUDE.md «Ошибки»): он в логе.
export const DELIVERY_CRASH_MESSAGE =
  'Сбой на нашей стороне при отправке. Отправьте рассылку заново; не поможет — напишите разработчику.';

export interface SettleDeps {
  deliveryModel: Model<DeliveryRecord>;
  broadcastModel: Model<BroadcastRecord>;
  notifier: TeacherNotifier;
}

export async function settleOutcome(
  deps: SettleDeps,
  delivery: ClaimedDelivery,
  outcome: DeliveryOutcome,
  now: DateTime,
): Promise<void> {
  await applyOutcome(deps.deliveryModel, delivery._id, outcome);
  if (outcome.status === 'failed' && outcome.notifyTeacher) {
    await deps.notifier.notifyDeliveryFailed(
      {
        deliveryId: delivery._id.toString(),
        broadcastId: delivery.broadcastId.toString(),
        channelId: delivery.channelId.toString(),
        error: outcome.error,
      },
      now,
    );
  }
  await refreshBroadcastStatus(
    deps.deliveryModel,
    deps.broadcastModel,
    delivery.broadcastId,
    now,
  );
}

/** Сбой вне адаптера считается обычной неудачной попыткой с повтором: через 2
 * и 10 минут, потом `failed` и уведомление учителю. Раньше такая доставка
 * оставалась в `sending`, каждые DELIVERY_STALE_LOCK_MIN минут падала заново и
 * не доходила ни до «Не отправлено», ни до учителя (прод 2026-12-20: канал ВК
 * без адаптера, рассылка висела в «Отправляется»). */
export function settleCrash(
  deps: SettleDeps,
  delivery: ClaimedDelivery,
  now: DateTime,
): Promise<void> {
  const outcome = nextDeliveryOutcome(
    { status: 'failed', error: DELIVERY_CRASH_MESSAGE, retryable: true },
    delivery.attempts,
    now,
  );
  return settleOutcome(deps, delivery, outcome, now);
}
