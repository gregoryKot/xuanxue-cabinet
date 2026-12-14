// Текст DM «пока бота не было, вам проверили работы» (ADR-0201) — чистая
// логика, без Mongo и DI. Один список вместо сообщения на работу: человек,
// только что подключивший бота, не должен получить пачку одиночных сообщений.
// Итоги — те же фразы, что в «работу проверили» (OUTCOME_LABELS): про один и
// тот же итог в боте и в кабинете говорят одними словами. Комментарии учителя
// сюда не попадают: в строке ленты их нет (notification.schema.ts).
import type { GradingOutcome } from '@xuanxue/shared';
import { OUTCOME_LABELS } from './exam-graded-message';

export interface UnreadExamItem {
  examTitle: string | undefined;
  outcome: GradingOutcome;
}

function itemLine({ examTitle, outcome }: UnreadExamItem): string {
  const label = OUTCOME_LABELS[outcome];
  return examTitle ? `«${examTitle}» — ${label}` : label;
}

/** `moreCount` — сколько работ не поместилось в список (сверх лимита выборки). */
export function examBackfillMessage(
  items: readonly UnreadExamItem[],
  moreCount: number,
  publicUrl: string | undefined,
): string {
  const header =
    items.length + moreCount === 1
      ? 'Пока бот не был подключён, учитель проверил вашу работу:'
      : 'Пока бот не был подключён, учитель проверил ваши работы:';
  const parts = [[header, ...items.map(itemLine)].join('\n')];
  if (moreCount > 0) parts.push(`И ещё ${moreCount}.`);
  if (publicUrl) parts.push(`Кабинет: ${publicUrl}`);
  return parts.join('\n\n');
}
