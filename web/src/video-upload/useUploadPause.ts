// Пауза загрузки видео перед повтором (ADR-0137) для проверки кодеков
// (useExamVideoCodecBackfill.ts): сама пауза — общая, uploadPause.ts (её же берёт
// стор загрузок, ADR-0205); хук добавляет только снятие по `online`.
import { useEffect, useMemo } from 'react';
import { useLatest } from '../hooks/useLatest';
import { createUploadPause, type UploadPause } from './uploadPause';

/** `onWaiting` зовётся при входе в паузу — по нему ставится фаза `waiting`. */
export function useUploadPause(
  sleep: (ms: number) => Promise<void>,
  onWaiting: () => void,
): UploadPause {
  const latestSleep = useLatest(sleep);
  const latestOnWaiting = useLatest(onWaiting);
  // Одна пауза на всё время жизни хука: смена `sleep`/`onWaiting` между рендерами
  // не должна терять ожидающий повтор.
  const pause = useMemo(
    () =>
      createUploadPause(
        (ms) => latestSleep.current(ms),
        () => latestOnWaiting.current(),
      ),
    [latestSleep, latestOnWaiting],
  );

  useEffect(() => {
    // Сеть вернулась — продолжаем сами, не дожидаясь таймера паузы (ADR-0137).
    window.addEventListener('online', pause.release);
    return () => window.removeEventListener('online', pause.release);
  }, [pause]);

  return pause;
}
