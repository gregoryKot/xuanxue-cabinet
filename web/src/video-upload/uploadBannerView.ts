// Вид плашки загрузки (ADR-0205): тип, общая сборка и проценты. Выбор плашки и тексты
// состояний — uploadBannerText.ts.
import type { BannerVideoUpload } from './videoUploadBannerSource';
import { plainProgressText, uploadPercent } from './uploadProgressText';

export const OPEN_LESSON_LABEL = 'Открыть занятие';
const RESUME_LABEL = 'Продолжить сейчас';
const DISMISS_LABEL = 'Убрать';
const BAR_LABEL = 'Загрузка записи';

export interface UploadBannerView {
  /** Начало строки; без подписи занятия — вся строка. */
  lead: string;
  /** Подпись занятия — её, а не процент, усекает многоточие. */
  label: string | null;
  /** Конец строки после подписи, с `**` для RichText. */
  tail: string;
  /** Куда ведёт плашка. */
  to: string;
  percent: number;
  barLabel: string;
  valueText: string;
  /** Что сказать скринридеру: четверти, пауза, сбой и «Запись загружена». */
  announcement: string;
  /** Видимая подпись-ссылка «Открыть занятие» (сама плашка уже ссылка). */
  openLabel: string | null;
  /** Кнопка «Продолжить сейчас» — ключи загрузок, которые она возобновляет. */
  resumeKeys: string[];
  resumeLabel: string;
  /** Кнопка «Убрать» у сбоя и «готово» — ключ записи, которую она сбрасывает. */
  dismissKey: string | null;
  dismissLabel: string;
}

export function percentOf(items: BannerVideoUpload[], isConfirmedOnly = false): number {
  const sum = (pick: (item: BannerVideoUpload) => number) =>
    items.reduce((total, item) => total + pick(item), 0);
  return uploadPercent({
    confirmedBytes: sum((item) => item.state.confirmedBytes),
    inFlightBytes: isConfirmedOnly ? 0 : sum((item) => item.state.inFlightBytes),
    totalBytes: sum((item) => item.state.totalBytes),
  });
}

export function buildBannerView(
  parts: Pick<UploadBannerView, 'lead' | 'label' | 'tail' | 'to' | 'percent'> &
    Partial<UploadBannerView>,
): UploadBannerView {
  const text = `${parts.lead}${parts.label ?? ''}${parts.tail}`;
  return {
    barLabel: BAR_LABEL,
    valueText: plainProgressText(text),
    announcement: '',
    openLabel: null,
    resumeKeys: [],
    resumeLabel: RESUME_LABEL,
    dismissKey: null,
    dismissLabel: DISMISS_LABEL,
    ...parts,
  };
}
