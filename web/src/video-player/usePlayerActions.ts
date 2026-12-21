// Действия кнопок панели над `<video>` (ADR-0208): логика отдельно от разметки,
// чтобы PlayerChrome только рисовал.
import { useCallback, type RefObject } from 'react';

export const SKIP_SECONDS = 10;

/** Время в границах записи; длительность ещё неизвестна — только не меньше нуля. */
export function clampSeek(time: number, duration: number): number {
  const upper = Number.isFinite(duration) ? duration : Number.POSITIVE_INFINITY;
  return Math.min(Math.max(time, 0), upper);
}

export function usePlayerActions(videoRef: RefObject<HTMLVideoElement | null>) {
  const seekTo = useCallback(
    (time: number) => {
      const video = videoRef.current;
      if (video) video.currentTime = clampSeek(time, video.duration);
    },
    [videoRef],
  );

  const seekBy = useCallback(
    (delta: number) => {
      const video = videoRef.current;
      if (video) seekTo(video.currentTime + delta);
    },
    [seekTo, videoRef],
  );

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (!video.paused && !video.ended) {
      video.pause();
      return;
    }
    // В конце записи «Смотреть сначала»: явная перемотка надёжнее, чем
    // умолчание браузера. Отказ play() после нажатия (обрыв, AbortError от
    // перезагрузки восстановлением) молчит: состояние покажет событие pause.
    if (video.ended) video.currentTime = 0;
    video.play().catch(() => null);
  }, [videoRef]);

  return { seekTo, seekBy, togglePlay };
}
