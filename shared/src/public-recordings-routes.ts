// Записи карты маршрутов (api-routes.ts, ADR-0148) — запись занятия по ссылке без
// входа (PublicRecordingsController, ADR-0204). `/video` (302 на R2) и `/video/poster`
// (jpeg) в карту не входят: это не JSON.
import type { PublicRecordingDto } from './public-recordings';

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
}

export const PUBLIC_RECORDINGS_ROUTE_KEYS: Record<keyof PublicRecordingsRoutes, true> = {
  'GET /public/recordings/:token': true,
  'POST /public/recordings/:token/views': true,
};
