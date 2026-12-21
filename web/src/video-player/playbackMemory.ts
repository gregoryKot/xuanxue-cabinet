// Место просмотра записи на этом устройстве (ADR-0208, шаг 14). Ученик пришёл
// «подвигаться два раза в неделю» и смотрит запись урока в два захода: второй раз
// кадр предлагает «Продолжить с 23:10». На сервер место не уходит: данные
// остаются на телефоне, а запись «кто и где остановился» без входа (страница
// `/r/<токен>`) не имела бы владельца.
//
// Ключ — короткий хеш адреса видео, не сам адрес: у публичной записи в адресе
// токен ссылки, а токен в открытом виде в localStorage не лежит (SECURITY §2).
// Хеш необратим на практике и нужен только сравнить «то же видео», показать его
// никуда не может.
//
// Чистая работа с хранилищем без React; подписка на видео — usePlaybackMemory.ts.
// `now` — параметром (CLAUDE.md «Детерминизм»).
const STORAGE_KEY = 'xuanxue.playerMemory';

/** Короткие записи не запоминаем: ради пяти минут «продолжить» только мешает. */
export const MIN_REMEMBER_DURATION_SECONDS = 300;
/** Первые секунды — случайный запуск или просмотр кадра, не «место». */
export const HEAD_SKIP_SECONDS = 10;
/** Последние секунды — титры и «до свидания»: человек досмотрел. */
export const TAIL_SKIP_SECONDS = 15;
/** Хранилище на телефоне небольшое и общее со всем кабинетом. */
export const MAX_REMEMBERED_RECORDINGS = 50;
/** Раз в несколько секунд, а не на каждый `timeupdate` (их 4 в секунду). */
export const SAVE_INTERVAL_MS = 5000;

interface Entry {
  key: string;
  position: number;
  savedAt: number;
}

export type MemoryAction = 'save' | 'clear' | 'skip';

/** cyrb53: 53 бита без зависимостей; для сравнения «то же видео» хватает с большим
 * запасом, а короткая строка не раздувает хранилище. */
export function hashRecordingKey(id: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < id.length; i += 1) {
    const code = id.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** Что делать с записью о месте при таком положении: сохранить, стереть
 * (досмотрел) или не трогать (мало длины или ещё самое начало). */
export function decideMemory(position: number, duration: number): MemoryAction {
  if (!Number.isFinite(duration) || duration <= MIN_REMEMBER_DURATION_SECONDS) {
    return 'skip';
  }
  if (!Number.isFinite(position)) return 'skip';
  if (position >= duration - TAIL_SKIP_SECONDS) return 'clear';
  if (position < HEAD_SKIP_SECONDS) return 'skip';
  return 'save';
}

function isEntry(value: unknown): value is Entry {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.key === 'string' &&
    typeof record.position === 'number' &&
    Number.isFinite(record.position) &&
    record.position > 0 &&
    typeof record.savedAt === 'number'
  );
}

/** Битый JSON, чужая форма или недоступное хранилище (приватный режим Safari) —
 * «ничего не помним»: плеер работает как раньше. */
function readEntries(): Entry[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter(isEntry) : [];
  } catch {
    return [];
  }
}

function writeEntries(entries: Entry[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // переполнено или недоступно — теряем только удобство «продолжить»
  }
}

/** Секунда, на которой остановился зритель; `null` — записи нет. */
export function readPlace(key: string): number | null {
  return readEntries().find((entry) => entry.key === key)?.position ?? null;
}

export function savePlace(key: string, position: number, now: number): void {
  const others = readEntries().filter((entry) => entry.key !== key);
  const entries = [...others, { key, position: Math.floor(position), savedAt: now }];
  // Вытесняются самые давние: новая запись всегда в конце после сортировки.
  entries.sort((a, b) => a.savedAt - b.savedAt);
  writeEntries(entries.slice(-MAX_REMEMBERED_RECORDINGS));
}

export function clearPlace(key: string): void {
  const entries = readEntries();
  const rest = entries.filter((entry) => entry.key !== key);
  if (rest.length !== entries.length) writeEntries(rest);
}
