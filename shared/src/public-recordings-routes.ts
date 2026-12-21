// Записи карты маршрутов (api-routes.ts, ADR-0148) — запись занятия по ссылке без
// входа (PublicRecordingsController, ADR-0204). `/video` (302 на R2) и `/video/poster`
// (jpeg) в карту не входят: это не JSON.
import type { PublicRecordingDto } from './public-recordings';
import type { VideoPlaybackReport } from './video-playback';

export interface PublicRecordingsRoutes {
  'GET /public/recordings/:token': {
    query: undefined;
    body: undefined;
    response: PublicRecordingDto;
  };
  // Один раз на запуск просмотра (ADR-0204): число для учителя.
  'POST /public/recordings/:token/views': {
    query: undefined;
    body: undefined;
    response: void;
  };
  // Плеер сообщает: запись пошла или не открылась (ADR-0205). Не то же, что `views`:
  // там «по ссылке смотрели» для учителя, здесь счётчики для школы.
  'POST /public/recordings/:token/play-events': {
    query: undefined;
    body: VideoPlaybackReport;
    response: void;
  };
}

export const PUBLIC_RECORDINGS_ROUTE_KEYS: Record<keyof PublicRecordingsRoutes, true> = {
  'GET /public/recordings/:token': true,
  'POST /public/recordings/:token/views': true,
  'POST /public/recordings/:token/play-events': true,
};
