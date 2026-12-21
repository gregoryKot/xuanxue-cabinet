// Третья фраза числа раздела «Занятия» (ADR-0025, ADR-0208): сколько записей загружено
// файлом за период и сколько загрузок не закончены. Акценты `**…**` рисует RichText,
// поэтому фраза живёт в web (check-text-accents.mjs). Склонение — pluralRu.
import {
  formatDaysRu,
  pluralRu,
  type LessonRecordingSummaryDto,
  type PluralForms,
} from '@xuanxue/shared';

const RECORD_FORMS: PluralForms = {
  one: 'запись',
  few: 'записи',
  many: 'записей',
  other: 'записей',
};
// Сказуемое согласуется с числом: одна загрузка не закончена, две — не закончены,
// пять — не закончено; загружена одна запись, загружено две и пять.
const UPLOADED_FORMS: PluralForms = {
  one: 'загружена',
  few: 'загружено',
  many: 'загружено',
  other: 'загружено',
};
const PENDING_FORMS: PluralForms = {
  one: 'загрузка не закончена',
  few: 'загрузки не закончены',
  many: 'загрузок не закончено',
  other: 'загрузок не закончено',
};
const ONE_PENDING = 'одна загрузка не закончена';

function pendingPhrase(pending: number): string {
  return pending === 1 ? ONE_PENDING : `${pending} ${pluralRu(pending, PENDING_FORMS)}`;
}

/** Пустая строка, когда сказать нечего: ни загрузок, ни незаконченных. */
export function formatUploadsSummary(summary: LessonRecordingSummaryDto): string {
  // При выкате старый инстанс ещё отвечает без `uploads` (expand → contract): молчим.
  const uploads: LessonRecordingSummaryDto['uploads'] | undefined = summary.uploads;
  if (!uploads) return '';
  const { uploaded, pending } = uploads;
  if (uploaded === 0 && pending === 0) return '';
  if (uploaded === 0) {
    const phrase = pendingPhrase(pending);
    return `${phrase.charAt(0).toUpperCase()}${phrase.slice(1)}.`;
  }
  const done = `За ${formatDaysRu(summary.periodDays)} файлом ${pluralRu(uploaded, UPLOADED_FORMS)} **${uploaded} ${pluralRu(uploaded, RECORD_FORMS)}**`;
  return pending === 0 ? `${done}.` : `${done}, ${pendingPhrase(pending)}.`;
}
