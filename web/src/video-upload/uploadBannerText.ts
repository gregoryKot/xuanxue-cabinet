// Тексты и выбор плашки загрузки (ADR-0205), чистые функции без DOM. Плашка одна на
// всю оболочку: если загрузок несколько, показываем самую требовательную — сбой, потом
// «загружена» (ждёт, пока занятие откроют); идущие, когда их две и больше, сливаются в одну
// строку со средним процентом по байтам (проще, чем список из двух строк, и не
// растёт вместе с числом загрузок).
import { pluralRu } from '@xuanxue/shared';
import type { BannerVideoUpload } from './videoUploadBannerSource';
import { PERCENT_SIGN, progressAnnouncement } from './uploadProgressText';
import {
  buildBannerView,
  OPEN_LESSON_LABEL,
  percentOf,
  type UploadBannerView,
} from './uploadBannerView';
import { isVideoUploadActive } from './videoUploadState';

const WAITING_TEXT = 'Связь пропала — продолжим сами, как только она вернётся';
const WAITING_ANNOUNCEMENT = 'Связь пропала, загрузка продолжится сама';
const READY_ANNOUNCEMENT = 'Запись загружена';
const FAILED_ANNOUNCEMENT = 'Загрузка записи остановилась';
const RECORDING_FORMS = {
  one: 'запись',
  few: 'записи',
  many: 'записей',
  other: 'записи',
} as const;

const isRunning = (item: BannerVideoUpload) => isVideoUploadActive(item.state);
const isWaiting = (item: BannerVideoUpload) => item.state.phase === 'waiting';

function singleView(item: BannerVideoUpload): UploadBannerView {
  const { state, label, returnTo: to } = item;
  if (item.isResultWaiting) {
    // Запись уже стоит в занятии (ADR-0207): плашка только сообщает и ведёт к нему.
    return buildBannerView({
      lead: 'Запись «',
      label,
      tail: '» загружена',
      to,
      percent: 100,
      announcement: READY_ANNOUNCEMENT,
      openLabel: OPEN_LESSON_LABEL,
      dismissKey: item.key,
    });
  }
  if (state.phase === 'failed') {
    const percent = percentOf([item], true);
    return buildBannerView({
      lead: `Загрузка записи остановилась на **${percent}${PERCENT_SIGN}**`,
      label: null,
      tail: '',
      to,
      percent,
      announcement: FAILED_ANNOUNCEMENT,
      openLabel: OPEN_LESSON_LABEL,
      dismissKey: item.key,
    });
  }
  const percent = percentOf([item]);
  if (isWaiting(item)) {
    return buildBannerView({
      lead: WAITING_TEXT,
      label: null,
      tail: '',
      to,
      percent,
      announcement: WAITING_ANNOUNCEMENT,
      resumeKeys: [item.key],
    });
  }
  return buildBannerView({
    lead: 'Запись «',
    label,
    tail: `» загружается — **${percent}${PERCENT_SIGN}**`,
    to,
    percent,
    announcement: progressAnnouncement(state.peakPercent),
  });
}

function runningView(running: BannerVideoUpload[], first: BannerVideoUpload) {
  const percent = percentOf(running);
  if (running.every(isWaiting)) {
    return buildBannerView({
      lead: WAITING_TEXT,
      label: null,
      tail: '',
      to: first.returnTo,
      percent,
      announcement: WAITING_ANNOUNCEMENT,
      resumeKeys: running.map((item) => item.key),
    });
  }
  return buildBannerView({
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
  return running.length === 1 ? singleView(first) : runningView(running, first);
}
