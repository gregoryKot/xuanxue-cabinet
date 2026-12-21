// Web Locks на загрузку записи: вкладка, которая её ведёт, держит замок по id загрузки,
// пока та идёт. Вторая вкладка видит замок и не предлагает «продолжить» загрузку, которая
// уже идёт, — два потока в одну загрузку сломали бы друг другу части. Закрытая вкладка
// замок отдаёт сама. Нет Web Locks (старый браузер) — прежнее поведение: замков нет, только
// реестр загрузок этой вкладки.
import { isVideoUploadActive } from '../video-upload/videoUploadState';
import {
  getVideoUploadState,
  subscribeVideoUploads,
} from '../video-upload/videoUploadStore';

const LOCK_PREFIX = 'recording-upload:';

// Замки этой вкладки: id загрузки → ключ в сторе и функция отпускания. Замок отпускается,
// когда загрузка в сторе перестала идти (кончилась, упала, отменена) — даже если экран
// занятия давно закрыт.
interface HeldLock {
  storeKey: string;
  /** Загрузка кончилась раньше, чем браузер выдал замок: отпустить сразу, как выдаст. */
  isDone: boolean;
  release: () => void;
}
const held = new Map<string, HeldLock>();
let isWatching = false;

function releaseFinished(): void {
  held.forEach((lock, videoId) => {
    if (isVideoUploadActive(getVideoUploadState(lock.storeKey))) return;
    lock.isDone = true;
    lock.release();
    held.delete(videoId);
  });
}

/** Загрузка `videoId` идёт в этой вкладке под ключом стора `storeKey`. Реестр ведётся и без
 * Web Locks: по нему экран находит id своей идущей загрузки, чтобы отменить её на сервере. */
export function holdUploadLock(videoId: string, storeKey: string): void {
  if (held.has(videoId)) return;
  if (!isWatching) {
    isWatching = true;
    subscribeVideoUploads(releaseFinished);
  }
  const lock: HeldLock = { storeKey, isDone: false, release: () => {} };
  held.set(videoId, lock);
  if (!navigator.locks) return;
  void navigator.locks.request(
    `${LOCK_PREFIX}${videoId}`,
    { ifAvailable: true },
    (granted) =>
      granted
        ? new Promise<void>((resolve) => {
            lock.release = resolve;
            if (lock.isDone) resolve();
          })
        : undefined,
  );
}

/** Эту загрузку ведёт другая вкладка. Своя вкладка не в счёт: её загрузку экран и так
 * видит в сторе. Без Web Locks ответ всегда «нет». */
export async function isUploadRunningElsewhere(videoId: string): Promise<boolean> {
  if (!navigator.locks || held.has(videoId)) return false;
  const { held: heldLocks } = await navigator.locks.query();
  return (heldLocks ?? []).some((lock) => lock.name === `${LOCK_PREFIX}${videoId}`);
}

/** Id загрузки, которая сейчас идёт в этой вкладке под ключом стора; `null` — не идёт. */
export function runningUploadId(storeKey: string): string | null {
  for (const [videoId, lock] of held) if (lock.storeKey === storeKey) return videoId;
  return null;
}
