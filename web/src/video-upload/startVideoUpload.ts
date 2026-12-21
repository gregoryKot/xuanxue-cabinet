// Запуск загрузки видео под ключом (ADR-0205): запись в сторе (videoUploadStore.ts),
// пауза перед повтором, ветка «сжатие → загрузка». Вынесено из стора (файловый лимит,
// CLAUDE.md «Храповики»): стор хранит записи, этот шаг знает, что в них происходит.
import type { VideoCodec } from '@xuanxue/shared';
import { beginVideoUpload } from './beginVideoUpload';
import { canCompressVideo, type compressVideo } from './compressVideo';
import { compressThenUpload } from './compressThenUpload';
import { createUploadPause } from './uploadPause';
import { toWaitingState } from './videoUploadState';
import { beginEntryRun, type VideoUploadMeta } from './videoUploadRegistry';
import type { VideoUploadTransport } from './videoUploadTypes';

export interface StartVideoUploadParams<TResult extends object> extends VideoUploadMeta {
  file: File;
  createTransport: () => VideoUploadTransport<TResult>;
  onDone: (result: TResult) => void;
  maxBytes: number;
  tooLargeMessage: string;
  sleep: (ms: number) => Promise<void>;
  canCompress: boolean;
  compress: typeof compressVideo;
  /** Явный ключ: запись переживает уход экрана и после конца — итог и ход заберёт
   * вернувшийся экран. Без него запись принадлежит одному экземпляру хука и уходит вместе с ним. */
  isKeyed: boolean;
}

export function startVideoUpload<TResult extends object>(
  key: string,
  params: StartVideoUploadParams<TResult>,
): void {
  const { file, maxBytes, tooLargeMessage } = params;
  const run = beginEntryRun(key, { ...params, fileName: file.name });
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
      onDone: (result) => run.deliver(result, params.onDone),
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
