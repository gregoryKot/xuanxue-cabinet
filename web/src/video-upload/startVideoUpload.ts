// Запуск загрузки видео под ключом (ADR-0205): запись в сторе (videoUploadStore.ts),
// пауза перед повтором, ветка «сжатие → загрузка». Вынесено из стора (файловый лимит,
// CLAUDE.md «Храповики»): стор хранит записи, этот шаг знает, что в них происходит.
import type { VideoCodec } from '@xuanxue/shared';
import { beginVideoUpload } from './beginVideoUpload';
import { canCompressVideo, type compressVideo } from './compressVideo';
import { compressThenUpload } from './compressThenUpload';
import { createUploadPause } from './uploadPause';
import {
  IDLE_VIDEO_UPLOAD_STATE,
  toWaitingState,
  type VideoUploadState,
} from './videoUploadState';
import type { SetStateAction } from 'react';
import {
  entries,
  setEntryState,
  stopRun,
  type Entry,
  type VideoUploadMeta,
} from './videoUploadStore';
import type { VideoUploadTransport } from './videoUploadTypes';

interface EntryRun {
  signal: AbortSignal;
  isCancelled: () => boolean;
  setState: (action: SetStateAction<VideoUploadState>) => void;
  /** Что умеет текущий прогон: снять паузу и пропустить сжатие. */
  setControls: (release: () => void, skip: (() => void) | null) => void;
}

/** Открывает запись под ключом (или забирает существующую), обрывает прежний прогон
 * и выдаёт новому его сигнал отмены и запись состояния. Сам прогон — startVideoUpload.ts. */
function beginEntryRun(
  key: string,
  meta: VideoUploadMeta & { isKeyed: boolean },
): EntryRun {
  const entry: Entry = entries.get(key) ?? {
    state: IDLE_VIDEO_UPLOAD_STATE,
    runId: 0,
    controller: null,
    skip: null,
    release: () => undefined,
    isKeyed: meta.isKeyed,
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
  });
  return {
    signal: controller.signal,
    isCancelled: () => entry.runId !== thisRun || controller.signal.aborted,
    setState: (action) => setEntryState(key, entry, action),
    setControls: (release, skip) => Object.assign(entry, { release, skip }),
  };
}

export interface StartVideoUploadParams<TResult extends object> extends VideoUploadMeta {
  file: File;
  createTransport: () => VideoUploadTransport<TResult>;
  onDone: (result: TResult) => void;
  maxBytes: number;
  tooLargeMessage: string;
  sleep: (ms: number) => Promise<void>;
  canCompress: boolean;
  compress: typeof compressVideo;
  /** Явный ключ: запись переживает уход экрана и после конца — её заберёт вернувшийся
   * экран. Без него запись принадлежит одному экземпляру хука и уходит вместе с ним. */
  isKeyed: boolean;
}

export function startVideoUpload<TResult extends object>(
  key: string,
  params: StartVideoUploadParams<TResult>,
): void {
  const { file, maxBytes, tooLargeMessage } = params;
  const run = beginEntryRun(key, params);
  const { signal, isCancelled, setState } = run;
  const pause = createUploadPause(params.sleep, () => setState(toWaitingState));
  run.setControls(pause.release, null);

  const upload = (prepared: Blob, codec?: VideoCodec) =>
    beginVideoUpload({
      prepared,
      codec,
      transport: params.createTransport(),
      signal,
      isCancelled,
      waitForResume: pause.waitForResume,
      setState,
      onDone: params.onDone,
      maxBytes,
      tooLargeMessage,
    });

  // Без сжатия: beginVideoUpload сам ставит `uploading` или отказ по размеру.
  if (!params.canCompress || !canCompressVideo()) {
    upload(file);
    return;
  }
  const skip = compressThenUpload({
    file,
    signal,
    isCancelled,
    compress: params.compress,
    maxBytes,
    setState,
    upload,
  });
  run.setControls(pause.release, skip);
}
