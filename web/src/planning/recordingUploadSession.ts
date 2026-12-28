// Что экран записи занятия помнит о загрузке, пока вкладка жива, — по ключу стора загрузки.
// Хранится вне хука, а не в его состоянии: учитель уходит со страницы занятия и возвращается,
// а загрузка (и её транспорт, созданный старым экземпляром хука) идёт дальше. Название и
// ссылка, вписанные после возврата, должны дойти до сервера; «ссылка занята» и id загрузки
// нужны вернувшемуся экрану, чтобы показать честный текст и убрать загрузку.
// Перезагрузку вкладки память не переживает: тогда поля возвращает незаконченная загрузка с
// сервера (`restoreUploadSession`), иначе повторный старт стёр бы их там (ADR-0212).
import type { PendingRecordingUploadDto } from '@xuanxue/shared';
interface RecordingUploadSession {
  title: string;
  url: string;
  /** `complete` отказал «ссылка занята» (409): файл встанет в занятие сам, без ссылки. */
  isLinkTaken: boolean;
  /** Id загрузки на сервере; `null` — старт ещё не ответил. */
  videoId: string | null;
  /** Учитель сам менял поле в этой вкладке: значение с сервера его не затирает. */
  isTitleTouched: boolean;
  isUrlTouched: boolean;
  /** В прошлый раз ссылка не разобралась: сервер её не хранит, а пост придержан. */
  isPostHeld: boolean;
  /** Ссылку или придержанный пост вернул сервер: блок с полем надо раскрыть. */
  isLinkRestored: boolean;
  /** Загрузка, чьи поля уже подставлены: второй раз не подставляем. */
  restoredUploadId: string | null;
}

const EMPTY_SESSION: RecordingUploadSession = {
  title: '',
  url: '',
  isLinkTaken: false,
  videoId: null,
  isTitleTouched: false,
  isUrlTouched: false,
  isPostHeld: false,
  isLinkRestored: false,
  restoredUploadId: null,
};
const sessions = new Map<string, RecordingUploadSession>();

export function readUploadSession(storeKey: string): RecordingUploadSession {
  return sessions.get(storeKey) ?? EMPTY_SESSION;
}

export function patchUploadSession(
  storeKey: string,
  patch: Partial<RecordingUploadSession>,
): void {
  sessions.set(storeKey, { ...readUploadSession(storeKey), ...patch });
}

export function clearUploadSession(storeKey: string): void {
  sessions.delete(storeKey);
}

/** Загрузки, чьи поля подставлены, больше нет (убрана или заменяется другим файлом):
 * придержанный пост уходит вместе с ней, как и подставленные ссылка с названием. Их же
 * можно оставить (`keepLink`): при замене файла учитель видит ссылку в поле и решает сам.
 * Вписанное в этой вкладке остаётся всегда. */
export function forgetRestoredUpload(storeKey: string, keepLink: boolean): void {
  const session = readUploadSession(storeKey);
  if (session.restoredUploadId === null) return;
  const title = keepLink || session.isTitleTouched ? session.title : '';
  const url = keepLink || session.isUrlTouched ? session.url : '';
  patchUploadSession(storeKey, {
    restoredUploadId: null,
    title,
    url,
    isPostHeld: false,
    isLinkRestored: keepLink && session.isLinkRestored && url !== '',
  });
}

/** Подставить в сессию то, что сервер помнит о незаконченной загрузке. Поля, которые
 * учитель уже менял в этой вкладке, не трогаем. */
export function restoreUploadSession(
  storeKey: string,
  upload: PendingRecordingUploadDto,
): void {
  const session = readUploadSession(storeKey);
  if (session.restoredUploadId === upload.id) return;
  const url = session.isUrlTouched ? session.url : (upload.url ?? '');
  const isPostHeld = !session.isUrlTouched && !url && upload.holdPost === true;
  patchUploadSession(storeKey, {
    restoredUploadId: upload.id,
    title: session.isTitleTouched ? session.title : (upload.title ?? ''),
    url,
    isPostHeld,
    isLinkRestored: !session.isUrlTouched && (url !== '' || isPostHeld),
  });
}
