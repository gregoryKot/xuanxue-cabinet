// Загрузка видео частями (ADR-0137, ADR-0165): экран заводит хук на каждое видео, а
// состояние и управление живут в сторе (videoUploadStore.ts, ADR-0205) — уход экрана
// загрузку не обрывает. Прогон — videoUploadRunner.ts, маршруты — транспорт вида видео;
// фазы: idle → compressing → uploading → waiting → done | failed | cancelled.
import { useCallback, useEffect, useId, useSyncExternalStore } from 'react';
import { useLatest } from '../hooks/useLatest';
import { startVideoUpload } from './startVideoUpload';
import { realSleep } from './uploadPause';
import { compressVideo } from './compressVideo';
import { type VideoUploadState } from './videoUploadState';
import {
  cancelVideoUpload,
  discardVideoUpload,
  getVideoUploadFileName,
  getVideoUploadState,
  resumeVideoUpload,
  skipVideoCompression,
  subscribeVideoUploads,
  watchVideoUpload,
} from './videoUploadStore';
import type { VideoUploadMeta } from './videoUploadRegistry';
import type { VideoUploadTransport } from './videoUploadTypes';

export interface UseVideoUploadOptions<TResult extends object> extends VideoUploadMeta {
  /** Собирает транспорт на каждый выбор файла — так он видит актуальные
   * `attemptId`/`itemId`. */
  createTransport: () => VideoUploadTransport<TResult>;
  /** Готовый результат — кладёт его на экран без второго GET (ADR-0087). Зовётся один
   * раз и сразу. Экран ушёл: без явного `uploadKey` итог получает этот же `onDone`,
   * с ним — итог ждёт экрана, который вернулся на тот же ключ, и уходит его `onDone`. */
  onDone: (result: TResult) => void;
  /** Потолок размера и текст отказа у каждого вида видео свой. */
  maxBytes: number;
  tooLargeMessage: string;
  sleep?: (ms: number) => Promise<void>;
  /** `false` — без сжатия: сжатие часа видео держит результат в памяти вкладки
   * (запись занятия, ADR-0180). */
  canCompress?: boolean;
  /** Подмена сжатия в тестах (сам перегон — compressVideo.ts). */
  compress?: typeof compressVideo;
  /** Ключ загрузки по сущности («занятие», «ответ на вопрос»): экран, вернувшийся с
   * тем же ключом, видит её ход. Без него — свой ключ у каждого экземпляра хука. */
  uploadKey?: string;
}

export interface UseVideoUploadResult {
  state: VideoUploadState;
  /** Имя файла, который грузится под этим ключом; `null` — загрузки нет. */
  fileName: string | null;
  /** Выбор (или повторный выбор того же) файла — начинает или продолжает
   * загрузку с первой недостающей части (сервер помнит принятые). */
  selectFile: (file: File) => void;
  /** Обрывает текущие запросы локально; на сервере загрузка остаётся —
   * выбор того же файла снова продолжит её (ADR-0137). */
  cancel: () => void;
  /** «Продолжить сейчас» — не ждать таймера паузы. */
  resumeNow: () => void;
  /** «Отправить без сжатия»: обрывает сжатие и грузит исходный файл. Вне фазы
   * сжатия ничего не делает. */
  skipCompression: () => void;
  /** Обрывает загрузку и забывает всё, что она оставила на экране — ошибку или
   * «отменено»: «Убрать видео» не должно оставлять за собой старую ошибку. */
  reset: () => void;
}

export function useVideoUpload<TResult extends object>({
  createTransport,
  onDone,
  maxBytes,
  tooLargeMessage,
  sleep = realSleep,
  canCompress = true,
  compress = compressVideo,
  uploadKey,
  label,
  returnTo,
}: UseVideoUploadOptions<TResult>): UseVideoUploadResult {
  const ownKey = useId();
  const key = uploadKey ?? ownKey;
  const isKeyed = uploadKey !== undefined;
  const state = useSyncExternalStore(subscribeVideoUploads, () =>
    getVideoUploadState(key),
  );
  const fileName = useSyncExternalStore(subscribeVideoUploads, () =>
    getVideoUploadFileName(key),
  );
  const latestOnDone = useLatest(onDone);
  useEffect(
    () => watchVideoUpload(key, (result) => latestOnDone.current(result as TResult)),
    [key, latestOnDone],
  );

  const selectFile = useCallback(
    (file: File) =>
      startVideoUpload(key, {
        file,
        createTransport,
        onDone,
        maxBytes,
        tooLargeMessage,
        sleep,
        canCompress,
        compress,
        isKeyed,
        label,
        returnTo,
      }),
    [
      key,
      createTransport,
      onDone,
      maxBytes,
      tooLargeMessage,
      sleep,
      canCompress,
      compress,
      isKeyed,
      label,
      returnTo,
    ],
  );
  const cancel = useCallback(() => cancelVideoUpload(key), [key]);
  const resumeNow = useCallback(() => resumeVideoUpload(key), [key]);
  const skipCompression = useCallback(() => skipVideoCompression(key), [key]);
  const reset = useCallback(() => discardVideoUpload(key), [key]);

  return { state, fileName, selectFile, cancel, resumeNow, skipCompression, reset };
}
