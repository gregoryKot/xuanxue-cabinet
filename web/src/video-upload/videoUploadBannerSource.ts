// Что показывает плашка загрузки на любом экране (ADR-0205): загрузки с подписью и
// адресом возврата — те, что идут, остановились с ошибкой или закончились, а экран
// занятия ещё не принял итог. Отдельный файл от стора (videoUploadStore.ts), чтобы
// тот остался в файловом лимите; снимок стабилен между изменениями, иначе
// useSyncExternalStore перерисовывал бы плашку в бесконечном цикле.
import { isVideoUploadActive } from './videoUploadState';
import type { VideoUploadState } from './videoUploadState';
import { entries, getVersion } from './videoUploadRegistry';

export interface BannerVideoUpload {
  key: string;
  state: VideoUploadState;
  label: string;
  returnTo: string;
  /** Загрузка кончилась, итог лежит в сторе и ждёт вернувшегося экрана занятия. */
  isResultWaiting: boolean;
}

let snapshot: { version: number; list: BannerVideoUpload[] } | null = null;

export function getBannerVideoUploads(): BannerVideoUpload[] {
  const version = getVersion();
  if (snapshot?.version === version) return snapshot.list;
  const list: BannerVideoUpload[] = [];
  entries.forEach((entry, key) => {
    const { state, label, returnTo } = entry;
    // Видео вопроса и ответ ученика подписи не передают — плашки у них нет.
    if (label === undefined || returnTo === undefined) return;
    const isResultWaiting = state.phase === 'done' && entry.pendingResult !== null;
    if (!isVideoUploadActive(state) && state.phase !== 'failed' && !isResultWaiting)
      return;
    list.push({ key, state, label, returnTo, isResultWaiting });
  });
  snapshot = { version, list };
  return list;
}
