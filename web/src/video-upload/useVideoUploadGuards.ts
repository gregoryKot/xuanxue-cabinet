// Всё, что бережёт страницу, пока в сторе (videoUploadStore.ts) идёт хоть одна
// загрузка видео, — независимо от экрана, на котором её начали (ADR-0205): экран не
// гаснет (iOS усыпляет страницу, ADR-0165), закрытие вкладки браузер переспросит,
// сеть вернулась — паузы перед повтором снимаются сразу (ADR-0137). Монтируется
// один раз в App.tsx.
import { useEffect, useSyncExternalStore } from 'react';
import { useWarnBeforeUnload } from '../hooks/useWarnBeforeUnload';
import { useScreenWakeLock } from './useScreenWakeLock';
import {
  hasActiveVideoUploads,
  resumeAllVideoUploads,
  subscribeVideoUploads,
} from './videoUploadStore';

export function useVideoUploadGuards(): void {
  const isActive = useSyncExternalStore(subscribeVideoUploads, () =>
    hasActiveVideoUploads(),
  );
  useScreenWakeLock(isActive);
  useWarnBeforeUnload(isActive);
  useEffect(() => {
    window.addEventListener('online', resumeAllVideoUploads);
    return () => window.removeEventListener('online', resumeAllVideoUploads);
  }, []);
}
