// Запись занятия по ссылке без входа (ADR-0204): YouTube недоступен части
// учеников, а файл записи уже лежит в R2 (ADR-0180). Штат открывает ссылку
// осознанным действием на странице занятия; кто знает ссылку, тот смотрит.
// Типы и константы — общие для api и web (CLAUDE.md «Структура и слои»).

/** Что видит человек без входа. Ровно эти поля и никаких других: маршрут открыт
 * всему интернету, лишнее поле здесь — утечка (маппер в api — allowlist). */
export interface PublicRecordingDto {
  /** Название записи, как его задал учитель; может быть пустым. */
  title: string;
  /** Название занятия (класса). */
  className: string;
  topic: string;
  startsAt: string; // ISO UTC с Z
  /** Есть ли кадр-превью: `GET /public/recordings/:token/video/poster`. */
  hasPoster: boolean;
}

/** Ссылка на запись для учителя: токен и сколько раз по ней запускали просмотр. */
export interface LessonVideoShareLinkDto {
  token: string;
  views: number;
  /** Только при выпуске нового токена: в посте осталась прежняя ссылка (ADR-0212). */
  hasStaleChannelPost?: boolean;
}

/** Тело `POST /lesson-videos/:id/share-link`: ссылку открывают со страницы занятия,
 * на паре «видео + занятие». Открытие с другого занятия выпускает новый токен. */
export interface OpenLessonVideoShareLinkInput {
  lessonId: string;
}

/** Состояние ссылки без побочного эффекта: `null` — ссылка закрыта или не открывалась. */
export interface LessonVideoShareStateDto {
  /** Действующая ссылка стоит в посте о записи для каналов (ADR-0212): закрытие
   * сломает и её. Поля нет — не стоит. */
  inChannelPost?: boolean;
  /** В посте стоит прежняя ссылка, уже мёртвая: доступ закрывали и открывали заново. */
  hasStaleChannelPost?: boolean;
  token: string | null;
  views: number;
}

/** Случайные 24 байта в base64url: 32 знака, угадать нельзя. */
export const PUBLIC_RECORDING_TOKEN_BYTES = 24;
/** Формат проверяется до похода в базу: мусор отсекается без запроса. */
export const PUBLIC_RECORDING_TOKEN_PATTERN = /^[A-Za-z0-9_-]{32}$/;

/** Один текст на любой отказ: неверный токен, закрытая ссылка, видео отвязано
 * от занятия или ещё грузится. Причину не раскрываем (SECURITY §3). VOICE: что
 * случилось и что сделать дальше. */
export const PUBLIC_RECORDING_NOT_FOUND_MESSAGE =
  'Эта ссылка на запись больше не работает. Попросите у учителя новую.';

/** Адрес не прошёл формат токена: ссылка обрезана или набрана руками. Отдельный
 * текст от `PUBLIC_RECORDING_NOT_FOUND_MESSAGE`: «больше не работает» про такой
 * адрес было бы неправдой. */
export const PUBLIC_RECORDING_BAD_ADDRESS_MESSAGE =
  'Проверьте, что адрес скопирован целиком, или попросите у учителя новую ссылку.';

/** Путь страницы записи на сайте: `/r/<токен>`. Префикс нужен и маршруту web, и
 * маске токена в логах api. */
export const PUBLIC_RECORDING_PATH_PREFIX = '/r';

/** Путь страницы записи без origin сайта: `/r/<токен>`. */
export function publicRecordingPath(token: string): string {
  return `${PUBLIC_RECORDING_PATH_PREFIX}/${token}`;
}

/** Адрес файла записи для `<video src>`: сервер отвечает 302 на подписанную ссылку R2
 * (ADR-0204). Кадр-превью — `<этот адрес>/poster`, как у остальных видео кабинета. */
export function publicRecordingVideoSrc(token: string): string {
  return `/api/public/recordings/${token}/video`;
}
