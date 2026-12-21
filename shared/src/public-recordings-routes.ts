// Записи карты маршрутов (api-routes.ts, ADR-0148) — запись занятия по ссылке без
// входа (PublicRecordingsController, ADR-0204). `/video` (302 на R2) и `/poster`
// (jpeg) в карту не входят: это не JSON.
import type { PublicRecordingDto } from './public-recordings';

export interface PublicRecordingsRoutes {
  'GET /public/recordings/:token': {
    query: undefined;
    body: undefined;
    response: PublicRecordingDto;
  };
}

export const PUBLIC_RECORDINGS_ROUTE_KEYS: Record<keyof PublicRecordingsRoutes, true> = {
  'GET /public/recordings/:token': true,
};
