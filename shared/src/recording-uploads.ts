// Загрузка записи, привязанная к занятию с первого запроса (ADR-0207). Файл грузится
// теми же частями, что `lesson-videos` (ADR-0165); отличие в старте и в конце: старт
// называет занятие, а `complete` сам ставит запись в занятие, отдельного шага
// `POST /lessons/:id/recording` у экрана больше нет.
import type { StartLessonVideoInput } from './lesson-videos';
import type { VideoUploadDto } from './video-uploads';

export interface StartRecordingUploadInput extends StartLessonVideoInput {
  lessonId: string;
  /** Название записи в посте канала; нет — название класса, как у записи со ссылкой. */
  title?: string;
  /** Ссылка для каналов (https). Нет — в пост идёт наша ссылка без входа (ADR-0212). */
  url?: string;
  /** Учитель вписал ссылку, но она не разобралась: пост в каналы не слать, иначе
   * вместо его ссылки ушла бы ссылка без входа (ADR-0212). */
  holdPost?: boolean;
}

/** Незаконченная загрузка записи (ADR-0209): то, что нужно экрану, чтобы показать её и
 * продолжить, без имени файла, ключа в хранилище и отпечатка. Части и их размер те же,
 * что у `VideoUploadDto`, — по ним браузер докачивает недостающие. */
export interface PendingRecordingUploadDto extends VideoUploadDto {
  lessonId: string;
  /** Заявленный размер файла, байты. */
  sizeBytes: number;
  /** Название будущей записи, если учитель его задал. */
  title?: string;
  /** Ссылка для каналов, вписанная учителем: экран возвращает её в поле, чтобы повторный
   * старт после перезагрузки вкладки не стёр её на сервере (ADR-0212). */
  url?: string;
  /** Есть только `true`: ссылка не разобралась, пост придержан. Самой ссылки нет. */
  holdPost?: true;
  /** ISO 8601, UTC. */
  createdAt: string;
  updatedAt: string;
}

/** Query `GET /recording-uploads`: незаконченные загрузки записи того, кто спрашивает. */
export interface ListRecordingUploadsQuery {
  /** Только загрузки в это занятие. */
  lessonId?: string;
  /** По умолчанию 50, максимум 200 (LIST_LIMIT_DEFAULT / LIST_LIMIT_MAX). */
  limit?: number;
}
