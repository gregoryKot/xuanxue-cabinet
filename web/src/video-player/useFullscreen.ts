// «На весь экран» без своего листа (ADR-0208, шаг 15 — свой лист): системный
// полный экран контейнера там, где он есть (Android, iPad, компьютер), а на
// iPhone у элемента его нет — тогда `video.webkitEnterFullscreen()`, системный
// плеер. В нём наших кнопок не видно: это платформа, а не поломка.
import { useCallback, useEffect, useState, type RefObject } from 'react';

// У HTMLVideoElement в lib.dom этого webkit-метода нет.
type WebkitVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void };

function enterNative(video: HTMLVideoElement | null): void {
  try {
    const webkit: WebkitVideo | null = video;
    webkit?.webkitEnterFullscreen?.();
  } catch {
    // iOS отказывает, пока у видео нет метаданных; повторное нажатие сработает.
  }
}

/** Хотя бы один способ есть: кнопку без действия не рисуем. */
function isFullscreenSupported(): boolean {
  const webkit: WebkitVideo = HTMLVideoElement.prototype;
  return (
    typeof Element.prototype.requestFullscreen === 'function' ||
    typeof webkit.webkitEnterFullscreen === 'function'
  );
}

export function useFullscreen(
  containerRef: RefObject<HTMLElement | null>,
  videoRef: RefObject<HTMLVideoElement | null>,
) {
  const [isActive, setActive] = useState(false);
  useEffect(() => {
    const sync = () => setActive(document.fullscreenElement === containerRef.current);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, [containerRef]);

  const toggle = useCallback(() => {
    const container = containerRef.current;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => null);
      return;
    }
    if (!container || typeof container.requestFullscreen !== 'function') {
      enterNative(videoRef.current);
      return;
    }
    // Отказ (политика страницы во фрейме) — тот же путь, что без поддержки.
    // Старый Safari отдаёт не промис, поэтому оборачиваем.
    Promise.resolve(container.requestFullscreen()).catch(() =>
      enterNative(videoRef.current),
    );
  }, [containerRef, videoRef]);

  return { isActive, isAvailable: isFullscreenSupported(), toggle };
}
