// Тексты и выбор плашки загрузки (ADR-0205), чистые функции без DOM. Плашка одна на
// всю оболочку: если загрузок несколько, показываем самую требовательную — сбой, потом
// «осталось добавить в занятие»; идущие, когда их две и больше, сливаются в одну
// строку со средним процентом по байтам (проще, чем список из двух строк, и не
// растёт вместе с числом загрузок).
import { pluralRu } from '@xuanxue/shared';
import type { BannerVideoUpload } from './videoUploadBannerSource';
import {
  PERCENT_SIGN,
  plainProgressText,
  progressAnnouncement,
  uploadPercent,
} from './uploadProgressText';
import { isVideoUploadActive } from './videoUploadState';

const OPEN_LESSON_LABEL = 'Открыть занятие';
const RESUME_LABEL = 'Продолжить сейчас';
const WAITING_TEXT = 'Связь пропала — продолжим сами, как только она вернётся';
const READY_TEXT = 'Запись загружена — осталось **добавить её в занятие**';
const READY_ANNOUNCEMENT = 'Запись загружена';
const RECORDING_FORMS = {
  one: 'запись',
  few: 'записи',
  many: 'записей',
  other: 'записи',
} as const;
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
  /** Что сказать скринридеру: четверти и «Запись загружена». */
  announcement: string;
  /** Видимая подпись-ссылка «Открыть занятие» (сама плашка уже ссылка). */
  openLabel: string | null;
  /** Кнопка «Продолжить сейчас» — ключ загрузки, которую она возобновляет. */
  resumeKey: string | null;
  resumeLabel: string;
}

const isRunning = (item: BannerVideoUpload) => isVideoUploadActive(item.state);

function percentOf(items: BannerVideoUpload[], isConfirmedOnly = false): number {
  const sum = (pick: (item: BannerVideoUpload) => number) =>
    items.reduce((total, item) => total + pick(item), 0);
  return uploadPercent({
    confirmedBytes: sum((item) => item.state.confirmedBytes),
    inFlightBytes: isConfirmedOnly ? 0 : sum((item) => item.state.inFlightBytes),
    totalBytes: sum((item) => item.state.totalBytes),
  });
}

function build(
  parts: Pick<UploadBannerView, 'lead' | 'label' | 'tail' | 'to' | 'percent'> &
    Partial<UploadBannerView>,
): UploadBannerView {
  const text = `${parts.lead}${parts.label ?? ''}${parts.tail}`;
  return {
    barLabel: BAR_LABEL,
    valueText: plainProgressText(text),
    announcement: '',
    openLabel: null,
    resumeKey: null,
    resumeLabel: RESUME_LABEL,
    ...parts,
  };
}

function singleView(item: BannerVideoUpload): UploadBannerView {
  const { state, label, returnTo: to } = item;
  if (item.isResultWaiting) {
    return build({
      lead: READY_TEXT,
      label: null,
      tail: '',
      to,
      percent: 100,
      announcement: READY_ANNOUNCEMENT,
      openLabel: OPEN_LESSON_LABEL,
    });
  }
  if (state.phase === 'failed') {
    const percent = percentOf([item], true);
    return build({
      lead: `Загрузка записи остановилась на **${percent}${PERCENT_SIGN}**`,
      label: null,
      tail: '',
      to,
      percent,
      openLabel: OPEN_LESSON_LABEL,
    });
  }
  const percent = percentOf([item]);
  const announcement = progressAnnouncement(state.peakPercent);
  if (state.phase === 'waiting') {
    return build({
      lead: WAITING_TEXT,
      label: null,
      tail: '',
      to,
      percent,
      announcement,
      resumeKey: item.key,
    });
  }
  return build({
    lead: 'Запись «',
    label,
    tail: `» загружается — **${percent}${PERCENT_SIGN}**`,
    to,
    percent,
    announcement,
  });
}

/** Плашка для списка загрузок на экране `pathname`; `null` — показывать нечего.
 * На самом экране занятия плашки нет: там полноценная полоса. */
export function describeUploadBanner(
  items: BannerVideoUpload[],
  pathname: string,
): UploadBannerView | null {
  const elsewhere = items.filter((item) => item.returnTo !== pathname);
  const needsAttention =
    elsewhere.find((item) => item.state.phase === 'failed') ??
    elsewhere.find((item) => item.isResultWaiting);
  if (needsAttention) return singleView(needsAttention);
  const running = elsewhere.filter(isRunning);
  const [first] = running;
  if (!first) return null;
  if (running.length === 1) return singleView(first);
  const percent = percentOf(running);
  return build({
    lead: `Загружаются **${running.length} ${pluralRu(running.length, RECORDING_FORMS)}** — **${percent}${PERCENT_SIGN}**`,
    label: null,
    tail: '',
    to: first.returnTo,
    percent,
    announcement: progressAnnouncement(
      Math.max(...running.map((item) => item.state.peakPercent)),
    ),
  });
}
