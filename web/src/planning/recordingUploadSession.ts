// Что экран записи занятия помнит о загрузке, пока вкладка жива, — по ключу стора загрузки.
// Хранится вне хука, а не в его состоянии: учитель уходит со страницы занятия и возвращается,
// а загрузка (и её транспорт, созданный старым экземпляром хука) идёт дальше. Название и
// ссылка, вписанные после возврата, должны дойти до сервера; «ссылка занята» и id загрузки
// нужны вернувшемуся экрану, чтобы показать честный текст и убрать загрузку.
interface RecordingUploadSession {
  title: string;
  url: string;
  /** `complete` отказал «ссылка занята» (409): файл встанет в занятие сам, без ссылки. */
  isLinkTaken: boolean;
  /** Id загрузки на сервере; `null` — старт ещё не ответил. */
  videoId: string | null;
}

const EMPTY_SESSION: RecordingUploadSession = {
  title: '',
  url: '',
  isLinkTaken: false,
  videoId: null,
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
