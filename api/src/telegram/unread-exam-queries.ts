// Выборка и разбор строк ленты для досылки (ADR-0201): отдельно от сервиса —
// файл сервиса держится в пределе размера.
import { decryptRecord } from '../utils/encryption';
import type { RawLeanNotification } from '../notifications/notification.mapper';
import { NOTIFICATION_ENCRYPT_SCHEMA } from '../notifications/notification.schema';
import type { UnreadExamItem } from './exam-backfill-message';

// Сколько работ в одном сообщении; остальные — строкой «И ещё N».
export const UNREAD_EXAM_LIST_LIMIT = 20;

/** Непрочитанные и не убранные «работу проверили», записанные до подключения.
 * `readAt: null` матчит и отсутствие поля (так «непрочитано» хранится в ленте). */
export function unreadExamFilter(userId: string, connectedAt: Date) {
  return {
    userId,
    kind: 'exam_result' as const,
    readAt: null,
    dismissedAt: null,
    outcome: { $exists: true },
    updatedAt: { $lt: connectedAt },
  };
}

/** Название формы в строке зашифровано — читать только через схему шифрования. */
export function toUnreadExamItem(raw: RawLeanNotification): UnreadExamItem | null {
  const { examTitle, outcome } = decryptRecord(raw, NOTIFICATION_ENCRYPT_SCHEMA);
  if (!outcome) return null;
  return { examTitle, outcome };
}
