// Внутренности стора загрузок видео (ADR-0205): реестр записей, зрители, подписчики и
// открытие прогона. Снаружи их не трогают — публичный вход один, videoUploadStore.ts
// (мутация в обход emit() не оповестила бы подписчиков useSyncExternalStore). Вынесено
// из стора ради файлового лимита (CLAUDE.md «Храповики»).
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

export interface Entry extends VideoUploadMeta {
  state: VideoUploadState;
  runId: number;
  controller: AbortController | null;
  skip: (() => void) | null;
  release: () => void;
  isKeyed: boolean;
  /** Имя выбранного файла: вернувшийся экран показывает «Файл … загружен». */
  fileName: string | null;
  /** Итог, который ждёт экран: загрузка с явным ключом кончилась, пока на ключ никто
   * не смотрел. Первый зритель заберёт его и обнулит. */
  pendingResult: object | null;
}

export type ResultHandler = (result: object) => void;

export const entries = new Map<string, Entry>();
/** Экраны, которые сейчас смотрят на ключ, и их приёмники итога; последний — самый
 * свежий. Запись без зрителей и без дела убирается. */
export const handlers = new Map<string, Set<ResultHandler>>();
export const listeners = new Set<() => void>();
/** Растёт при каждом изменении: по нему стор понимает, что снимок списка устарел. */
let version = 0;
export const getVersion = (): number => version;

export function emit(): void {
  version += 1;
  listeners.forEach((listener) => listener());
}

const noop = (): void => undefined;

export function stopRun(entry: Entry): void {
  entry.runId += 1;
  entry.controller?.abort();
  entry.release();
}

function isFinished(state: VideoUploadState): boolean {
  return (
    state.phase === 'done' || state.phase === 'failed' || state.phase === 'cancelled'
  );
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
  if (isFinished(entry.state)) {
    // Прогон кончился: замыкания на файл и на setState экрана запись не держит —
    // неувиденные записи с явным ключом живут до выхода из аккаунта.
    Object.assign(entry, { controller: null, skip: null, release: noop });
  }
  const isSeen = handlers.has(key);
  if (!isVideoUploadActive(entry.state) && !isSeen && !entry.isKeyed) entries.delete(key);
  emit();
}

export interface EntryRun {
  signal: AbortSignal;
  isCancelled: () => boolean;
  setState: (action: SetStateAction<VideoUploadState>) => void;
  /** Что умеет текущий прогон: снять паузу и пропустить сжатие. */
  setControls: (release: () => void, skip: (() => void) | null) => void;
  /** Отдаёт итог самому свежему смотрящему экрану. Никто не смотрит: запись с явным
   * ключом хранит итог для вернувшегося экрана, остальные — отдают `fallback`
   * (onDone экрана, который начал загрузку). */
  deliver: <T extends object>(result: T, fallback: (result: T) => void) => void;
}

/** Открывает запись под ключом (или забирает существующую), обрывает прежний прогон
 * и выдаёт новому его сигнал отмены и запись состояния. Сам прогон — startVideoUpload.ts. */
export function beginEntryRun(
  key: string,
  meta: VideoUploadMeta & { isKeyed: boolean; fileName: string },
): EntryRun {
  const entry: Entry = entries.get(key) ?? {
    state: IDLE_VIDEO_UPLOAD_STATE,
    runId: 0,
    controller: null,
    skip: null,
    release: noop,
    isKeyed: meta.isKeyed,
    fileName: null,
    pendingResult: null,
  };
  entries.set(key, entry);
  stopRun(entry);
  const thisRun = entry.runId;
  const controller = new AbortController();
  Object.assign(entry, {
    controller,
    skip: null,
    label: meta.label,
    returnTo: meta.returnTo,
    fileName: meta.fileName,
    pendingResult: null,
  });
  return {
    signal: controller.signal,
    isCancelled: () => entry.runId !== thisRun || controller.signal.aborted,
    setState: (action) => setEntryState(key, entry, action),
    setControls: (release, skip) => Object.assign(entry, { release, skip }),
    deliver: (result, fallback) => {
      const handler = [...(handlers.get(key) ?? [])].at(-1);
      if (handler) handler(result);
      else if (entry.isKeyed) entry.pendingResult = result;
      else fallback(result);
    },
  };
}
