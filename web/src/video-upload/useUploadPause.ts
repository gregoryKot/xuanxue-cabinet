// Пауза загрузки видео перед повтором (ADR-0137): ждёт таймера, но «Продолжить
// сейчас», возврат сети (`online`) или отмена снимают её досрочно. Вынесено из
// useVideoUpload.ts. После ADR-0205 загрузки видео ведёт стор (uploadPause.ts), хук
// остался у проверки кодеков (useExamVideoCodecBackfill.ts).
import { useCallback, useEffect, useRef } from 'react';
import { MS_IN_SECOND, type UploadPause } from './uploadPause';

/** `onWaiting` зовётся при входе в паузу — хук загрузки по нему ставит фазу
 * `waiting`. */
export function useUploadPause(
  sleep: (ms: number) => Promise<void>,
  onWaiting: () => void,
): UploadPause {
  const resumeRef = useRef<(() => void) | null>(null);

  const release = useCallback(() => {
    resumeRef.current?.();
    resumeRef.current = null;
  }, []);

  useEffect(() => {
    // Сеть вернулась — продолжаем сами, не дожидаясь таймера паузы (ADR-0137).
    window.addEventListener('online', release);
    return () => window.removeEventListener('online', release);
  }, [release]);

  const waitForResume = useCallback(
    (delaySec: number) => {
      onWaiting();
      return new Promise<void>((resolve) => {
        resumeRef.current = resolve;
        void sleep(delaySec * MS_IN_SECOND).then(resolve);
      });
    },
    [sleep, onWaiting],
  );

  return { waitForResume, release };
}
