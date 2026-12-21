// Записи карты маршрутов (api-routes.ts, ADR-0148) — запись занятия файлом
// (ADR-0180): загрузка частями, как у видео вопроса (ADR-0165): старт → части →
// complete. `GET /lesson-videos/:id` — 302 для `<video src>` — в карту не входит.
import type { LessonVideoDto, StartLessonVideoInput } from './lesson-videos';
import type {
  LessonVideoShareLinkDto,
  LessonVideoShareStateDto,
  OpenLessonVideoShareLinkInput,
} from './public-recordings';
import type { RawBody } from './raw-body';
import type { VideoPlaybackReport } from './video-playback';
import type { CompleteVideoUploadInput, VideoUploadDto } from './video-uploads';

export interface LessonVideosRoutes {
  'POST /lesson-videos/uploads': {
    query: undefined;
    body: StartLessonVideoInput;
    response: VideoUploadDto;
  };
  'PUT /lesson-videos/:id/parts/:n': {
    query: undefined;
    body: RawBody;
    response: VideoUploadDto;
  };
  'POST /lesson-videos/:id/complete': {
    query: undefined;
    body: CompleteVideoUploadInput;
    response: LessonVideoDto;
  };
  // Ссылка на запись без входа (ADR-0204): создать (идемпотентно) и закрыть.
  'GET /lesson-videos/:id/share-link': {
    query: undefined;
    body: undefined;
    response: LessonVideoShareStateDto;
  };
  'POST /lesson-videos/:id/share-link': {
    query: undefined;
    body: OpenLessonVideoShareLinkInput;
    response: LessonVideoShareLinkDto;
  };
  'DELETE /lesson-videos/:id/share-link': {
    query: undefined;
    body: undefined;
    response: void;
  };
  // Плеер сообщает: запись пошла или не открылась (ADR-0205). Только счётчики.
  'POST /lesson-videos/:id/play-events': {
    query: undefined;
    body: VideoPlaybackReport;
    response: void;
  };
}

export const LESSON_VIDEOS_ROUTE_KEYS: Record<keyof LessonVideosRoutes, true> = {
  'POST /lesson-videos/uploads': true,
  'PUT /lesson-videos/:id/parts/:n': true,
  'POST /lesson-videos/:id/complete': true,
  'GET /lesson-videos/:id/share-link': true,
  'POST /lesson-videos/:id/share-link': true,
  'DELETE /lesson-videos/:id/share-link': true,
  'POST /lesson-videos/:id/play-events': true,
};
