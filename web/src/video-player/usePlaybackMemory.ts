// Запоминает место просмотра и отдаёт его кадру (ADR-0208, шаг 14). Запись
// идёт раз в SAVE_INTERVAL_MS и сразу на паузе, в конце, при сворачивании
// вкладки, закрытии страницы и уходе с экрана: iOS выгружает вкладку без
// предупреждения, и последние минуты места иначе пропали бы.
import { useEffect, useRef, useState, type RefObject } from 'react';
import {
  SAVE_INTERVAL_MS,
  clearPlace,
  decideMemory,
  hashRecordingKey,
  readPlace,
  savePlace,
} from './playbackMemory';

interface PlaybackMemoryOptions {
  videoRef: RefObject<HTMLVideoElement | null>;
  src: string;
  isEnabled: boolean;
  /** Запуск с кадра (`useCoverStart.press`): `play()` обязан быть в жесте. */
  start: () => void;
}

/** Перемотка до загрузки метаданных. Большинство браузеров держат её как место
 * старта; остальным помогает `loadedmetadata`. Если к тому времени место уже
 * не нулевое, его выставила автопочинка (useVideoRecovery) — её не перебиваем. */
function setPositionSafely(video: HTMLVideoElement, position: number): void {
  try {
    video.currentTime = position;
  } catch {
    // старые браузеры бросают до метаданных — тогда сработает слушатель ниже
  }
}

/** Возвращает отмену слушателя: «С начала» после несостоявшегося «Продолжить»
 * не должно снова перематывать на старое место. */
function seekBeforeLoad(video: HTMLVideoElement, position: number): () => void {
  setPositionSafely(video, position);
  const onLoaded = () => {
    if (video.currentTime === 0) video.currentTime = position;
  };
  video.addEventListener('loadedmetadata', onLoaded, { once: true });
  return () => video.removeEventListener('loadedmetadata', onLoaded);
}

export function usePlaybackMemory({
  videoRef,
  src,
  isEnabled,
  start,
}: PlaybackMemoryOptions) {
  const key = hashRecordingKey(src);
  const [stored, setStored] = useState(() => ({
    key,
    place: isEnabled ? readPlace(key) : null,
  }));
  // Другое видео в том же компоненте — своё место (состояние от пропсов).
  if (stored.key !== key) setStored({ key, place: isEnabled ? readPlace(key) : null });
  const cancelSeekRef = useRef<(() => void) | null>(null);
  const resumeAt = stored.key === key ? stored.place : null;

  useEffect(() => {
    const video = videoRef.current;
    if (!isEnabled || !video) return;
    let lastSavedAt = 0;
    const persist = (isForced: boolean) => {
      const now = Date.now();
      if (!isForced && now - lastSavedAt < SAVE_INTERVAL_MS) return;
      const action = decideMemory(video.currentTime, video.duration);
      if (action === 'clear') clearPlace(key);
      if (action !== 'save') return;
      savePlace(key, video.currentTime, now);
      lastSavedAt = now;
    };
    const onTimeUpdate = () => persist(false);
    const onForced = () => persist(true);
    const onHidden = () => {
      if (document.hidden) persist(true);
    };
    video.addEventListener('timeupdate', onTimeUpdate);
    video.addEventListener('pause', onForced);
    video.addEventListener('ended', onForced);
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', onForced);
    return () => {
      video.removeEventListener('timeupdate', onTimeUpdate);
      video.removeEventListener('pause', onForced);
      video.removeEventListener('ended', onForced);
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('pagehide', onForced);
      persist(true);
    };
  }, [videoRef, key, isEnabled]);

  function resume(): void {
    const video = videoRef.current;
    cancelSeekRef.current?.();
    if (video && resumeAt !== null) {
      cancelSeekRef.current = seekBeforeLoad(video, resumeAt);
    }
    start();
  }

  function restart(): void {
    cancelSeekRef.current?.();
    cancelSeekRef.current = null;
    const video = videoRef.current;
    if (video) setPositionSafely(video, 0);
    clearPlace(key);
    setStored({ key, place: null });
    start();
  }

  return { resumeAt, resume, restart };
}
