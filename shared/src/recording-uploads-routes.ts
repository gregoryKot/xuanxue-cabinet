// Записи карты маршрутов (api-routes.ts, ADR-0148) — загрузка записи, привязанная к
// занятию (ADR-0207). Части файла идут прежним `PUT /lesson-videos/:id/parts/:n`.
import type { LessonDto } from './lessons';
import type {
  ListRecordingUploadsQuery,
  PendingRecordingUploadDto,
  StartRecordingUploadInput,
} from './recording-uploads';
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
  'GET /recording-uploads': {
    query: ListRecordingUploadsQuery;
    body: undefined;
    response: PendingRecordingUploadDto[];
  };
  'DELETE /recording-uploads/:videoId': {
    query: undefined;
    body: undefined;
    response: void;
  };
}

export const RECORDING_UPLOADS_ROUTE_KEYS: Record<keyof RecordingUploadsRoutes, true> = {
  'POST /recording-uploads': true,
  'POST /recording-uploads/:videoId/complete': true,
  'GET /recording-uploads': true,
  'DELETE /recording-uploads/:videoId': true,
};
