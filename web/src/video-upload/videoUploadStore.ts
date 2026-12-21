// Загрузки видео живут здесь, вне дерева React (ADR-0205): экран, начавший загрузку,
// может уйти — части идут дальше, итог сработает ровно один раз, а вернувшийся
// экран с тем же ключом видит ход и забирает итог. Тот же приём, что у
// setUnauthorizedListener в api/apiError.ts. Хук для экранов — useVideoUpload.ts,
// реестр и открытие прогона — videoUploadRegistry.ts.
import { isVideoUploadActive, IDLE_VIDEO_UPLOAD_STATE } from './videoUploadState';
import type { VideoUploadState } from './videoUploadState';
import {
  emit,
  entries,
  getVersion,
  handlers,
  listeners,
  setEntryState,
  stopRun,
  type ResultHandler,
  type VideoUploadMeta,
} from './videoUploadRegistry';

export interface ActiveVideoUpload extends VideoUploadMeta {
  key: string;
  state: VideoUploadState;
}

let activeSnapshot: { version: number; list: ActiveVideoUpload[] } | null = null;

export function subscribeVideoUploads(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Обрывает запросы локально; на сервере загрузка остаётся — тот же файл продолжит
 * её (ADR-0137). */
export function cancelVideoUpload(key: string): void {
  const entry = entries.get(key);
  if (!entry) return;
  stopRun(entry);
  setEntryState(key, entry, (prev) =>
    prev.phase === 'idle' || prev.phase === 'done'
      ? prev
      : { ...prev, phase: 'cancelled', error: null, canSkipCompression: false },
  );
}

/** Явный сброс записи: после принятия результата или отмены. Идущую загрузку обрывает. */
export function discardVideoUpload(key: string): void {
  const entry = entries.get(key);
  if (!entry) return;
  stopRun(entry);
  entries.delete(key);
  emit();
}

export function resumeVideoUpload(key: string): void {
  entries.get(key)?.release();
}

export function skipVideoCompression(key: string): void {
  entries.get(key)?.skip?.();
}

/** Сеть вернулась — все паузы перед повтором снимаются сразу (ADR-0137). */
export function resumeAllVideoUploads(): void {
  entries.forEach((entry) => entry.release());
}

/** Выход из аккаунта, 401, смена пользователя: чужие загрузки не должны дойти до
 * сервера под новой сессией. */
export function cancelAllVideoUploads(): void {
  if (entries.size === 0) return;
  entries.forEach(stopRun);
  entries.clear();
  emit();
}

/** Экран смотрит на ключ и принимает итог загрузки (`onResult`); возвращает отписку.
 * Итог, пришедший без зрителей, отдаётся первому вернувшемуся. Запись без явного
 * ключа уходит с концом загрузки; с явным — ждёт вернувшегося экрана, если загрузка
 * упала или не принята (в dev StrictMode размонтирует эффект на пробу, поэтому
 * принятый итог — единственное, что можно убрать сразу). */
export function watchVideoUpload(key: string, onResult: ResultHandler): () => void {
  const set = handlers.get(key) ?? new Set<ResultHandler>();
  set.add(onResult);
  handlers.set(key, set);
  const waiting = entries.get(key);
  if (waiting?.pendingResult) {
    const result = waiting.pendingResult;
    waiting.pendingResult = null;
    // Плашка загрузки (videoUploadBannerSource.ts) убирает «осталось добавить в занятие».
    emit();
    onResult(result);
  }
  return () => {
    set.delete(onResult);
    if (set.size === 0) handlers.delete(key);
    const entry = entries.get(key);
    if (set.size > 0 || !entry || isVideoUploadActive(entry.state)) return;
    const isWaitingForScreen =
      entry.isKeyed && (entry.state.phase !== 'done' || entry.pendingResult !== null);
    if (isWaitingForScreen) return;
    entries.delete(key);
    emit();
  };
}

export function getVideoUploadState(key: string): VideoUploadState {
  return entries.get(key)?.state ?? IDLE_VIDEO_UPLOAD_STATE;
}

export function getVideoUploadFileName(key: string): string | null {
  return entries.get(key)?.fileName ?? null;
}

/** Идут ли загрузки; `keyPrefix` — только с таким началом ключа. */
export function hasActiveVideoUploads(keyPrefix = ''): boolean {
  return [...entries].some(
    ([key, entry]) => key.startsWith(keyPrefix) && isVideoUploadActive(entry.state),
  );
}

/** Сколько записей держит реестр — для проверки «без утечки» в тестах. */
export function countVideoUploadEntries(): number {
  return entries.size;
}

export function getActiveVideoUploads(): ActiveVideoUpload[] {
  const version = getVersion();
  if (activeSnapshot?.version !== version) {
    const list = [...entries]
      .filter(([, entry]) => isVideoUploadActive(entry.state))
      .map(([key, { state, label, returnTo }]) => ({ key, state, label, returnTo }));
    activeSnapshot = { version, list };
  }
  return activeSnapshot.list;
}
