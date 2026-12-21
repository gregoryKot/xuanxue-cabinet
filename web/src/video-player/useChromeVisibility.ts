// Автоскрытие панели (ADR-0208): 3 с без касаний, только во время игры. Скрытая
// панель остаётся в дереве доступности и в порядке Tab: она лишь прозрачна и не
// ловит нажатия (иначе тап «показать панель» попал бы в невидимую «+10 с»),
// а клавиатурный фокус внутри возвращает её на экран. Фокус от нажатия мышью
// или пальцем не считается: Chrome ставит его на нажатую кнопку, и панель
// застряла бы на экране до конца занятия.
import {
  useCallback,
  useEffect,
  useRef,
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
    onFocus: (event: FocusEvent<HTMLElement>) => void;
    onBlur: (event: FocusEvent<HTMLElement>) => void;
    onPointerDownCapture: () => void;
    onClickCapture: () => void;
    onKeyDownCapture: () => void;
    onPointerMove: (event: PointerEvent<HTMLElement>) => void;
  };
}

interface VisibilityFlags {
  isPlaying: boolean;
  isWaiting: boolean;
  isEnded: boolean;
  /** Палец на шкале: панель не прячется, пока человек тянет. */
  isHolding: boolean;
}

/** Фокус клавиатуры по мнению браузера; без поддержки селектора — не знаем. */
function isFocusVisible(target: HTMLElement): boolean {
  try {
    return target.matches(':focus-visible');
  } catch {
    return false;
  }
}

export function useChromeVisibility(flags: VisibilityFlags): ChromeVisibility {
  const { isPlaying, isWaiting, isEnded, isHolding } = flags;
  const [isAwake, setAwake] = useState(true);
  // Каждое касание перезапускает отсчёт, даже если панель уже «не спит».
  const [wakeCount, setWakeCount] = useState(0);
  const [hasFocus, setFocus] = useState(false);
  const [isDismissed, setDismissed] = useState(false);
  // Последнее нажатие было мышью или пальцем и ещё не закончилось кликом:
  // фокус, который браузер ставит в этот момент, клавиатурным не считается.
  const isPointerActive = useRef(false);

  const wake = useCallback(() => {
    setDismissed(false);
    setAwake(true);
    setWakeCount((count) => count + 1);
  }, []);

  useEffect(() => {
    if (!isAwake) return;
    const timer = setTimeout(() => setAwake(false), AUTO_HIDE_MS);
    return () => clearTimeout(timer);
  }, [isAwake, wakeCount]);

  // Пуск или пауза: человек только что нажал, дать ему увидеть панель.
  useEffect(() => {
    wake();
  }, [isPlaying, wake]);

  const isVisible = isChromeVisible({
    isPlaying,
    isWaiting,
    isEnded,
    hasFocus: hasFocus || isHolding,
    isAwake,
    isDismissed,
  });

  return {
    isVisible,
    wake,
    toggle: () => {
      if (!isVisible) return wake();
      setAwake(false);
      setDismissed(true);
    },
    handlers: {
      onFocus: (event) => {
        if (isPointerActive.current && !isFocusVisible(event.target)) return;
        setFocus(true);
      },
      onBlur: (event) => {
        if (event.currentTarget.contains(event.relatedTarget)) return;
        isPointerActive.current = false;
        setFocus(false);
      },
      onPointerDownCapture: () => {
        isPointerActive.current = true;
      },
      onClickCapture: () => {
        isPointerActive.current = false;
      },
      onKeyDownCapture: () => {
        isPointerActive.current = false;
      },
      // Двигать курсор может только мышь, но неподвижный курсор панель не
      // держит: в полном экране он всегда над плеером.
      onPointerMove: (event) => {
        if (event.pointerType === 'mouse') wake();
      },
    },
  };
}
