// Смонтированы ли свои кнопки (ADR-0208): пока да, нативные controls сняты, а
// как только панель ушла (чанк не пришёл, она упала, поверх встала плашка
// отказа) — возвращены. Заодно запускает загрузку чанка, пока человек смотрит кадр.
import { useEffect, useState } from 'react';
import { preloadChrome } from './ChromeSlot';

export function useChromeReady(isEnabled: boolean) {
  const [isReady, setReady] = useState(false);
  useEffect(() => {
    if (isEnabled) preloadChrome();
  }, [isEnabled]);
  return { isChromeReady: isReady, onChromeReady: setReady };
}
