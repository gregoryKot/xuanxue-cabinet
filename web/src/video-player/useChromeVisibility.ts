// Автоскрытие панели (ADR-0208): 3 с без касаний, только во время игры. Скрытая
// панель остаётся в дереве доступности и в порядке Tab: она лишь прозрачна и не
// ловит нажатия (иначе тап «показать панель» попал бы в невидимую «+10 с»),
// а фокус внутри возвращает её на экран.
import {
  useCallback,
  useEffect,
  useState,
  type FocusEvent,
  type PointerEvent,
} from 'react';
import { AUTO_HIDE_MS, isChromeVisible } from './playerVisibility';

interface ChromeVisibility {
  isVisible: boolean;
  /** Продлить показ ещё на AUTO_HIDE_MS. */
  wake: () => void;
  /** Тап по видео: показать или спрятать. */
  toggle: () => void;
  handlers: {
    onFocus: () => void;
    onBlur: (event: FocusEvent<HTMLElement>) => void;
    onPointerEnter: (event: PointerEvent<HTMLElement>) => void;
    onPointerMove: (event: PointerEvent<HTMLElement>) => void;
    onPointerLeave: (event: PointerEvent<HTMLElement>) => void;
  };
}

export function useChromeVisibility(
  isPlaying: boolean,
  isWaiting: boolean,
  isHolding: boolean,
): ChromeVisibility {
  const [isAwake, setAwake] = useState(true);
  // Каждое касание перезапускает отсчёт, даже если панель уже «не спит».
  const [wakeCount, setWakeCount] = useState(0);
  const [hasFocus, setFocus] = useState(false);
  const [isHovered, setHovered] = useState(false);

  const wake = useCallback(() => {
    setAwake(true);
    setWakeCount((count) => count + 1);
  }, []);

  useEffect(() => {
    if (!isAwake) return;
    const timer = setTimeout(() => setAwake(false), AUTO_HIDE_MS);
    return () => clearTimeout(timer);
  }, [isAwake, wakeCount]);

  // Пуск или продолжение: человек только что нажал, дать ему увидеть панель.
  useEffect(() => {
    if (isPlaying) wake();
  }, [isPlaying, wake]);

  const isVisible = isChromeVisible({
    isPlaying,
    isWaiting,
    // Палец на шкале держит панель так же, как фокус клавиатуры.
    hasFocus: hasFocus || isHolding,
    isHovered,
    isAwake,
  });
  // Касание пальцем рождает и эмулированные события мыши: «наведение» от него
  // залипло бы навсегда, поэтому считается только настоящая мышь.
  const mouseOnly = (event: PointerEvent<HTMLElement>, action: () => void) => {
    if (event.pointerType === 'mouse') action();
  };

  return {
    isVisible,
    wake,
    toggle: () => {
      if (isVisible) setAwake(false);
      else wake();
    },
    handlers: {
      onFocus: () => setFocus(true),
      onBlur: (event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocus(false);
      },
      onPointerEnter: (event) => mouseOnly(event, () => setHovered(true)),
      onPointerMove: (event) => mouseOnly(event, wake),
      onPointerLeave: (event) => mouseOnly(event, () => setHovered(false)),
    },
  };
}
