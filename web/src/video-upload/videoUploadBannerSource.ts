// Что показывает плашка загрузки на любом экране (ADR-0205): загрузки с подписью и
// адресом возврата — те, что идут, остановились с ошибкой после начала отправки или закончились, а экран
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

// Общий пустой список: чужие загрузки (ответ ученика, видео вопроса) двигают версию,
// но плашку не трогают — useSyncExternalStore видит тот же объект.
const EMPTY: BannerVideoUpload[] = [];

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
    // Отказ до отправки (файл слишком большой): экран занятия уже показал причину, а
    // «остановилась на 0 %» про незапущенную загрузку неверно.
    const isFailedAfterSend = state.phase === 'failed' && state.totalBytes > 0;
    if (!isVideoUploadActive(state) && !isFailedAfterSend && !isResultWaiting) return;
    list.push({ key, state, label, returnTo, isResultWaiting });
  });
  snapshot = { version, list: list.length === 0 ? EMPTY : list };
  return snapshot.list;
}
