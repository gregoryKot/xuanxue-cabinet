// Вторая фраза числа раздела «Занятия» (ADR-0025, ADR-0206): сколько раз запускали записи,
// загруженные за период, сколько раз видео не открылось и сколько ждали первый кадр.
// Акценты `**…**` рисует RichText, поэтому фраза живёт в web, а не в shared (там маркер
// показался бы звёздочками в Telegram — check-text-accents.mjs). Склонение — pluralRu.
import {
  formatDaysRu,
  pluralRu,
  type LessonRecordingSummaryDto,
  type PluralForms,
  type VideoPlaybackSummaryDto,
} from '@xuanxue/shared';

const TIME_FORMS: PluralForms = { one: 'раз', few: 'раза', many: 'раз', other: 'раз' };
// Родительный падеж, потому что после «около»: «около 2 секунд», «около 21 секунды».
const SECOND_FORMS: PluralForms = {
  one: 'секунды',
  few: 'секунд',
  many: 'секунд',
  other: 'секунд',
};

function firstFramePhrase({
  firstFrameMsTotal,
  firstFrameSamples,
}: VideoPlaybackSummaryDto): string {
  if (firstFrameSamples === 0) return '';
  const seconds = Math.round(firstFrameMsTotal / firstFrameSamples / 1000);
  if (seconds < 1) return ' До первого кадра — меньше секунды.';
  return ` До первого кадра — около ${seconds} ${pluralRu(seconds, SECOND_FORMS)}.`;
}

/** Пустая строка, когда сказать нечего: ни занятий, ни запусков — первая часть строки
 * («Пока нечего показать…») уже честна, вторая «никто не запускал» была бы повтором. */
export function formatPlaybackSummary(summary: LessonRecordingSummaryDto): string {
  // При выкате старый инстанс ещё отвечает без `playback` (expand → contract):
  // новый экран на таком ответе молчит, а не падает.
  const playback: VideoPlaybackSummaryDto | undefined = summary.playback;
  if (!playback) return '';
  const { periodDays, lessonsPast } = summary;
  const { plays, playFailures } = playback;
  const period = formatDaysRu(periodDays);
  if (plays === 0 && playFailures === 0) {
    if (lessonsPast === 0) return '';
    return `Записи, загруженные за ${period}, пока никто не запускал.`;
  }
  if (plays === 0) {
    return `Записи, загруженные за ${period}, ни разу не запустились: **${playFailures} ${pluralRu(playFailures, TIME_FORMS)}** видео не открылось.`;
  }
  const failures =
    playFailures === 0
      ? ''
      : `, ${playFailures} ${pluralRu(playFailures, TIME_FORMS)} видео не открылось`;
  const started = `запускали **${plays} ${pluralRu(plays, TIME_FORMS)}**`;
  return `Записи, загруженные за ${period}, ${started}${failures}.${firstFramePhrase(playback)}`;
}
