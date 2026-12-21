// Счётчики воспроизведения записей (ADR-0206): сколько раз запись запускали, сколько
// раз она не открылась и сколько ждали первый кадр. Без людей: ни userId, ни IP, ни
// времени просмотра по людям — только числа на самой записи. Нужны владельцу, чтобы
// понять, играет ли запись у учеников в России, и сравнить до и после нового плеера.

/** Дольше двух минут до первого кадра — это уже не «медленно», а «не открылось»:
 * сверх границы значение обрезается, чтобы одна зависшая вкладка не портила среднее. */
export const PLAYBACK_FIRST_FRAME_MAX_MS = 120_000;

export const VIDEO_PLAYBACK_KINDS = ['started', 'failed'] as const;
export type VideoPlaybackKind = (typeof VIDEO_PLAYBACK_KINDS)[number];

/** Что плеер сообщает о себе: пошёл первый кадр (за сколько мс) или сдался. */
export type VideoPlaybackEvent =
  { kind: 'started'; firstFrameMs: number } | { kind: 'failed' };

/** Тело запроса: плоская форма события — её можно объявить классом DTO. */
export interface VideoPlaybackReport {
  kind: VideoPlaybackKind;
  firstFrameMs?: number;
}

/** Целые миллисекунды в границах 0…PLAYBACK_FIRST_FRAME_MAX_MS. */
export function clampFirstFrameMs(ms: number): number {
  return Math.min(PLAYBACK_FIRST_FRAME_MAX_MS, Math.max(0, Math.round(ms)));
}

/** Тело запроса → событие. `null` — тело не событие (запуск без времени). */
export function toVideoPlaybackEvent(
  report: VideoPlaybackReport,
): VideoPlaybackEvent | null {
  if (report.kind === 'failed') return { kind: 'failed' };
  if (report.firstFrameMs === undefined) return null;
  return { kind: 'started', firstFrameMs: clampFirstFrameMs(report.firstFrameMs) };
}

/** Суммы по записям, загруженным за период. */
export interface VideoPlaybackSummaryDto {
  plays: number;
  playFailures: number;
  firstFrameMsTotal: number;
  firstFrameSamples: number;
}
