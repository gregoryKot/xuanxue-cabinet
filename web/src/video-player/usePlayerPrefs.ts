// Настройки плеера для React (playerPrefs.ts) и их применение к `<video>`.
import { useEffect, useMemo, useSyncExternalStore, type RefObject } from 'react';
import {
  nextRate,
  parsePrefs,
  readRawPrefs,
  subscribePrefs,
  updatePrefs,
} from './playerPrefs';

export function usePlayerPrefs() {
  const raw = useSyncExternalStore(subscribePrefs, readRawPrefs);
  const prefs = useMemo(() => parsePrefs(raw), [raw]);
  return {
    ...prefs,
    cycleRate: () => updatePrefs({ rate: nextRate(prefs.rate) }),
    setMirrored: (isMirrored: boolean) =>
      updatePrefs(isMirrored ? { isMirrored, hasSeenMirrorHint: true } : { isMirrored }),
  };
}

/** Ставит сохранённую скорость на `<video>` и отдаёт, зеркалить ли кадр.
 * `video.load()` автопочинки (useVideoRecovery) сбрасывает `playbackRate` к
 * `defaultPlaybackRate`, поэтому задаём обе величины и повторяем на `loadstart`
 * и `loadedmetadata` для браузеров, которые сбрасывают позже. */
export function useAppliedPrefs(
  videoRef: RefObject<HTMLVideoElement | null>,
  isEnabled: boolean,
): { isMirrored: boolean } {
  const { rate, isMirrored } = usePlayerPrefs();
  useEffect(() => {
    const video = videoRef.current;
    if (!isEnabled || !video) return;
    const apply = () => {
      video.defaultPlaybackRate = rate;
      video.playbackRate = rate;
    };
    apply();
    video.addEventListener('loadstart', apply);
    video.addEventListener('loadedmetadata', apply);
    return () => {
      video.removeEventListener('loadstart', apply);
      video.removeEventListener('loadedmetadata', apply);
    };
  }, [videoRef, isEnabled, rate]);
  return { isMirrored: isEnabled && isMirrored };
}
