// Загрузка записи, привязанная к занятию с первого запроса (ADR-0207). Файл грузится
// теми же частями, что `lesson-videos` (ADR-0165); отличие в старте и в конце: старт
// называет занятие, а `complete` сам ставит запись в занятие, отдельного шага
// `POST /lessons/:id/recording` у экрана больше нет.
import type { StartLessonVideoInput } from './lesson-videos';

export interface StartRecordingUploadInput extends StartLessonVideoInput {
  lessonId: string;
  /** Название записи в посте канала; нет — название класса, как у записи со ссылкой. */
  title?: string;
  /** Ссылка для каналов (https). Нет — запись видна только в кабинете. */
  url?: string;
}
