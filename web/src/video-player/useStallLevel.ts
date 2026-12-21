// Что сказать человеку, когда видео ждёт данные (ADR-0208, план §1): короткая
// заминка молчит, чтобы подпись не мигала на быстрой сети; дольше 0,7 с —
// «Загружаем…»; дольше 9 с — честное «Интернет медленный».
import { useEffect, useState } from 'react';

export type StallLevel = 'none' | 'loading' | 'slow';

export const STALL_LOADING_MS = 700;
export const STALL_SLOW_MS = 9000;
export const SLOW_TEXT = 'Интернет медленный, видео догружается';

export function useStallLevel(isWaiting: boolean): StallLevel {
  const [level, setLevel] = useState<StallLevel>('none');
  useEffect(() => {
    if (!isWaiting) return;
    const loading = setTimeout(() => setLevel('loading'), STALL_LOADING_MS);
    const slow = setTimeout(() => setLevel('slow'), STALL_SLOW_MS);
    return () => {
      clearTimeout(loading);
      clearTimeout(slow);
      setLevel('none');
    };
  }, [isWaiting]);
  return isWaiting ? level : 'none';
}
