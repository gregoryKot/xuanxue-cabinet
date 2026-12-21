// Место для своих кнопок: ленивый чанк PlayerChrome за границей ошибок
// (ADR-0208). Чанк не пришёл (сеть, устаревшая сборка) или панель упала при
// рендере — слот молча остаётся пустым, `onReady(false)` не вызывается, и
// у видео остаются нативные controls: плеер без красивых кнопок лучше плеера
// без кнопок. Повторных попыток нет: упавшая панель до перезагрузки страницы
// не возвращается, чтобы не мигать двойными кнопками.
import { Component, lazy, Suspense, type ReactNode, type RefObject } from 'react';
import { reportClientError } from '../errors/reportClientError';

// Сбой загрузки чанка — это связь, а не баг: в отчёт на сервер (а оттуда
// владельцу в Telegram) он не идёт, иначе плохой интернет у одного ученика
// стал бы потоком сообщений.
let hasChunkFailed = false;
const loadChrome = () =>
  import('./PlayerChrome').catch((error: unknown) => {
    hasChunkFailed = true;
    throw error;
  });
const PlayerChrome = lazy(loadChrome);
// Пульт под видео (скорость, зеркало): свой чанк и та же граница ошибок.
const PlayerTray = lazy(() => import('./PlayerTray'));

/** Чанк начинает грузиться, пока человек смотрит кадр: к нажатию «Смотреть»
 * кнопки уже у него. Сбой тут молчит: он повторится в самом слоте. */
export function preloadChrome(): void {
  loadChrome().catch(() => null);
}

interface BoundaryProps {
  children: ReactNode;
}

class ChromeBoundary extends Component<BoundaryProps, { hasFailed: boolean }> {
  override state = { hasFailed: false };

  static getDerivedStateFromError(): { hasFailed: boolean } {
    return { hasFailed: true };
  }

  override componentDidCatch(error: Error): void {
    if (!hasChunkFailed) void reportClientError('render', error);
  }

  override render(): ReactNode {
    return this.state.hasFailed ? null : this.props.children;
  }
}

interface ChromeSlotProps {
  videoRef: RefObject<HTMLVideoElement | null>;
  containerRef: RefObject<HTMLElement | null>;
  onReady: (isReady: boolean) => void;
}

export function ChromeSlot(props: ChromeSlotProps) {
  return (
    <ChromeBoundary>
      <Suspense fallback={null}>
        <PlayerChrome {...props} />
      </Suspense>
    </ChromeBoundary>
  );
}

/** Пульт под видео; упал чанк или рендер — слот пуст, плеер играет как есть. */
export function TraySlot() {
  return (
    <ChromeBoundary>
      <Suspense fallback={null}>
        <PlayerTray />
      </Suspense>
    </ChromeBoundary>
  );
}
