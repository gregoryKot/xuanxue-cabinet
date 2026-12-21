// Отчёты плеера о воспроизведении записи (ADR-0205): запись пошла или не открылась.
// Адрес зависит от того, кто смотрит: вошедший — по id видео, зритель по ссылке — по
// токену. Плеер не знает про адреса, ему отдают готовую функцию.
import type { VideoPlaybackEvent } from '@xuanxue/shared';
import { apiRoute } from './apiRoute';

export type PlaybackSender = (event: VideoPlaybackEvent) => Promise<unknown>;

export function lessonVideoPlaybackSender(id: string): PlaybackSender {
  return (event) =>
    apiRoute('POST /lesson-videos/:id/play-events', { params: { id }, body: event });
}

export function publicRecordingPlaybackSender(token: string): PlaybackSender {
  return (event) =>
    apiRoute('POST /public/recordings/:token/play-events', {
      params: { token },
      body: event,
    });
}
