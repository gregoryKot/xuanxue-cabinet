// Загрузки видео живут здесь, вне дерева React (ADR-0205): экран, начавший загрузку,
// может уйти — части идут дальше, onDone сработает ровно один раз, а вернувшийся
// экран с тем же ключом видит ход и итог. Тот же приём, что у setUnauthorizedListener
// в api/apiError.ts. Хук для экранов — useVideoUpload.ts.
import type { SetStateAction } from 'react';
import {
  IDLE_VIDEO_UPLOAD_STATE,
  isVideoUploadActive,
  type VideoUploadState,
} from './videoUploadState';

export interface VideoUploadMeta {
  /** Подпись загрузки для плашки «идёт загрузка» на любом экране. */
  label?: string;
  /** Куда вернуть человека к этой загрузке. */
  returnTo?: string;
}

export interface ActiveVideoUpload extends VideoUploadMeta {
  key: string;
  state: VideoUploadState;
}

export interface Entry extends VideoUploadMeta {
  state: VideoUploadState;
  runId: number;
  controller: AbortController | null;
  skip: (() => void) | null;
  release: () => void;
  isKeyed: boolean;
}

export const entries = new Map<string, Entry>();
/** Сколько экранов сейчас смотрят на ключ: запись без зрителей и без дела убирается. */
const viewers = new Map<string, number>();
const listeners = new Set<() => void>();
let activeCache: ActiveVideoUpload[] | null = null;

function emit(): void {
  activeCache = null;
  listeners.forEach((listener) => listener());
}

export function subscribeVideoUploads(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function dropIfAbandoned(key: string, entry: Entry): void {
  const isSeen = (viewers.get(key) ?? 0) > 0;
  if (isVideoUploadActive(entry.state) || isSeen || entry.isKeyed) return;
  entries.delete(key);
}

export function setEntryState(
  key: string,
  entry: Entry,
  action: SetStateAction<VideoUploadState>,
): void {
  // Запись могли сбросить или заменить, пока запрос был в пути — поздний ответ
  // старого прогона её не воскрешает.
  if (entries.get(key) !== entry) return;
  entry.state = typeof action === 'function' ? action(entry.state) : action;
  dropIfAbandoned(key, entry);
  emit();
}

export function stopRun(entry: Entry): void {
  entry.runId += 1;
  entry.controller?.abort();
  entry.release();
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

/** Экран смотрит на ключ; возвращает отписку. Конец загрузки без зрителей — запись
 * без явного ключа уходит. */
export function watchVideoUpload(key: string): () => void {
  const bump = (delta: number): number => {
    const next = (viewers.get(key) ?? 0) + delta;
    if (next > 0) viewers.set(key, next);
    else viewers.delete(key);
    return next;
  };
  bump(1);
  return () => {
    const entry = entries.get(key);
    if (bump(-1) > 0 || !entry || isVideoUploadActive(entry.state)) return;
    entries.delete(key);
    emit();
  };
}

export function getVideoUploadState(key: string): VideoUploadState {
  return entries.get(key)?.state ?? IDLE_VIDEO_UPLOAD_STATE;
}

/** Идут ли загрузки; `keyPrefix` — только с таким началом ключа. */
export function hasActiveVideoUploads(keyPrefix = ''): boolean {
  return [...entries].some(
    ([key, entry]) => key.startsWith(keyPrefix) && isVideoUploadActive(entry.state),
  );
}

export function getActiveVideoUploads(): ActiveVideoUpload[] {
  activeCache ??= [...entries]
    .filter(([, entry]) => isVideoUploadActive(entry.state))
    .map(([key, { state, label, returnTo }]) => ({ key, state, label, returnTo }));
  return activeCache;
}
