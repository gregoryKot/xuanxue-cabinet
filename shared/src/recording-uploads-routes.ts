// Записи карты маршрутов (api-routes.ts, ADR-0148) — загрузка записи, привязанная к
// занятию (ADR-0207). Части файла идут прежним `PUT /lesson-videos/:id/parts/:n`.
import type { LessonDto } from './lessons';
import type { StartRecordingUploadInput } from './recording-uploads';
import type { CompleteVideoUploadInput, VideoUploadDto } from './video-uploads';

export interface RecordingUploadsRoutes {
  'POST /recording-uploads': {
    query: undefined;
    body: StartRecordingUploadInput;
    response: VideoUploadDto;
  };
  'POST /recording-uploads/:videoId/complete': {
    query: undefined;
    body: CompleteVideoUploadInput;
    response: LessonDto;
  };
}

export const RECORDING_UPLOADS_ROUTE_KEYS: Record<keyof RecordingUploadsRoutes, true> = {
  'POST /recording-uploads': true,
  'POST /recording-uploads/:videoId/complete': true,
};
