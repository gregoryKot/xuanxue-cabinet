// Пауза загрузки видео перед повтором (ADR-0137): ждёт таймера, но «Продолжить
// сейчас», возврат сети (`online`, его слушает useVideoUploadGuards.ts) или отмена
// снимают её досрочно. Не хук: загрузка живёт в сторе вне React (videoUploadStore.ts).

/** Настоящая пауза — по умолчанию; тесты подставляют свою без реальных
 * таймеров (CLAUDE.md «Детерминизм»). */
export function realSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const MS_IN_SECOND = 1000;

export interface UploadPause {
  waitForResume: (delaySec: number) => Promise<void>;
  /** Снимает текущую паузу; без паузы ничего не делает. */
  release: () => void;
}

/** `onWaiting` зовётся при входе в паузу — по нему ставится фаза `waiting`. */
export function createUploadPause(
  sleep: (ms: number) => Promise<void>,
  onWaiting: () => void,
): UploadPause {
  let resume: (() => void) | null = null;
  return {
    release: () => {
      resume?.();
      resume = null;
    },
    waitForResume: (delaySec) => {
      onWaiting();
      return new Promise<void>((resolve) => {
        resume = resolve;
        void sleep(delaySec * MS_IN_SECOND).then(resolve);
      });
    },
  };
}
