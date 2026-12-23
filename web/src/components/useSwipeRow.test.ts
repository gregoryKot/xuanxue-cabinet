// Жест SwipeRow.tsx — чистая логика без DOM (CLAUDE.md «Любой код с логикой
// приезжает с тестом», уровень «чистая логика»). Просьба владельца
// 2026-09-22: «уведомление нельзя смахнуть, удалить» — открытие/закрытие по
// порогу, вертикальный жест строку не трогает, сдвиг не выходит за ширину
// кнопки. Доступность и разметка — SwipeRow.test.tsx.
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { TouchEvent } from 'react';
import { SWIPE_BUTTON_WIDTH, useSwipeRow } from './useSwipeRow';

/** Фейковое касание — хук читает `touches` и `timeStamp`, остальные поля
 * TouchEvent тесту не нужны. Время по умолчанию одно и то же: без прошедшего
 * времени броска нет и решает путь. */
function touch(clientX: number, clientY: number, timeStamp = 0): TouchEvent {
  return {
    touches: [{ identifier: 1, clientX, clientY }],
    timeStamp,
  } as unknown as TouchEvent;
}

/** Отпускание: пальцев на экране не осталось. */
function lift(timeStamp = 0): TouchEvent {
  return { touches: [], timeStamp } as unknown as TouchEvent;
}

describe('useSwipeRow — начальное состояние', () => {
  it('закрыта, сдвига нет, перетаскивание не идёт', () => {
    const { result } = renderHook(() => useSwipeRow());

    expect(result.current.open).toBe(false);
    expect(result.current.offset).toBe(0);
    expect(result.current.dragging).toBe(false);
  });
});

describe('useSwipeRow — вертикальный жест', () => {
  it('|dy| >= |dx| — строку не двигаем и не открываем на отпускании', () => {
    const { result } = renderHook(() => useSwipeRow());

    act(() => result.current.onTouchStart(touch(100, 100)));
    act(() => result.current.onTouchMove(touch(110, 160))); // dx=10, dy=60
    expect(result.current.offset).toBe(0);
    expect(result.current.dragging).toBe(false);

    act(() => result.current.onTouchEnd(lift()));
    expect(result.current.open).toBe(false);
  });
});

describe('useSwipeRow — порог открытия (половина ширины кнопки)', () => {
  it('сдвиг больше половины — на отпускании строка открыта, сдвиг равен ширине кнопки', () => {
    const { result } = renderHook(() => useSwipeRow());

    act(() => result.current.onTouchStart(touch(300, 100)));
    act(() => result.current.onTouchMove(touch(300 - SWIPE_BUTTON_WIDTH * 0.7, 100)));
    expect(result.current.dragging).toBe(true);

    act(() => result.current.onTouchEnd(lift()));
    expect(result.current.open).toBe(true);
    expect(result.current.offset).toBe(SWIPE_BUTTON_WIDTH);
    expect(result.current.dragging).toBe(false);
  });

  it('сдвиг меньше половины — на отпускании строка закрыта, сдвиг обнулён', () => {
    const { result } = renderHook(() => useSwipeRow());

    act(() => result.current.onTouchStart(touch(300, 100)));
    act(() => result.current.onTouchMove(touch(300 - SWIPE_BUTTON_WIDTH * 0.3, 100)));
    act(() => result.current.onTouchEnd(lift()));

    expect(result.current.open).toBe(false);
    expect(result.current.offset).toBe(0);
  });

  it('открытую строку можно докрыть жестом вправо меньше половины оставшегося', () => {
    const { result } = renderHook(() => useSwipeRow());
    act(() => result.current.onTouchStart(touch(300, 100)));
    act(() => result.current.onTouchMove(touch(300 - SWIPE_BUTTON_WIDTH, 100)));
    act(() => result.current.onTouchEnd(lift()));
    expect(result.current.open).toBe(true);

    // Из открытого положения тащим вправо на 0.6 ширины кнопки — остаток
    // (0.4 ширины) меньше порога открытия, строка обязана закрыться, а не
    // остаться открытой из-за того, что жест начался из открытого состояния.
    act(() => result.current.onTouchStart(touch(300, 100)));
    act(() => result.current.onTouchMove(touch(300 + SWIPE_BUTTON_WIDTH * 0.6, 100)));
    act(() => result.current.onTouchEnd(lift()));

    expect(result.current.open).toBe(false);
  });
});

describe('useSwipeRow — сдвиг ограничен шириной кнопки', () => {
  it('жест дальше ширины кнопки не сдвигает строку больше SWIPE_BUTTON_WIDTH', () => {
    const { result } = renderHook(() => useSwipeRow());

    act(() => result.current.onTouchStart(touch(500, 100)));
    act(() => result.current.onTouchMove(touch(500 - SWIPE_BUTTON_WIDTH * 3, 100)));

    expect(result.current.offset).toBe(SWIPE_BUTTON_WIDTH);
  });

  it('сдвиг не уходит в отрицательный (только влево)', () => {
    const { result } = renderHook(() => useSwipeRow());

    // Закрытая строка, потянутая вправо — офсет не должен стать отрицательным.
    act(() => result.current.onTouchStart(touch(100, 100)));
    act(() => result.current.onTouchMove(touch(100 + SWIPE_BUTTON_WIDTH, 100)));

    expect(result.current.offset).toBe(0);
  });
});

type Gesture = ReturnType<typeof useSwipeRow>;

/** Горизонтальный смах на `dx` px за `durationMs`. */
function swipe(result: { current: Gesture }, dx: number, durationMs: number): void {
  act(() => result.current.onTouchStart(touch(300, 100, 1000)));
  act(() => result.current.onTouchMove(touch(300 + dx, 100)));
  act(() => result.current.onTouchEnd(lift(1000 + durationMs)));
}

describe('useSwipeRow — скорость смаха', () => {
  it('быстрый короткий смах влево открывает', () => {
    const { result } = renderHook(() => useSwipeRow());

    swipe(result, -20, 50);

    expect(result.current.open).toBe(true);
  });

  it('быстрый короткий смах вправо закрывает открытую строку', () => {
    const { result } = renderHook(() => useSwipeRow());
    act(() => result.current.openRow());

    swipe(result, 20, 50);

    expect(result.current.open).toBe(false);
  });

  it('медленный короткий смах не открывает', () => {
    const { result } = renderHook(() => useSwipeRow());

    swipe(result, -20, 600);

    expect(result.current.open).toBe(false);
  });

  it('медленный длинный смах открывает по пройденному пути', () => {
    const { result } = renderHook(() => useSwipeRow());

    swipe(result, -60, 600);

    expect(result.current.open).toBe(true);
  });

  it('быстрый вертикальный жест ничего не меняет', () => {
    const { result } = renderHook(() => useSwipeRow());
    act(() => result.current.openRow());

    act(() => result.current.onTouchStart(touch(300, 100, 1000)));
    act(() => result.current.onTouchMove(touch(320, 160)));
    act(() => result.current.onTouchEnd(lift(1050)));

    expect(result.current.open).toBe(true);
  });
});

describe('useSwipeRow — второй палец и отмена касания', () => {
  const first = { identifier: 1, clientX: 240, clientY: 100 };
  const second = { identifier: 2, clientX: 40, clientY: 100 };
  const event = (...touches: (typeof first)[]) =>
    ({ touches, timeStamp: 0 }) as unknown as TouchEvent;

  it('второй палец не перебрасывает строку, и после отрыва первого тоже', () => {
    const { result } = renderHook(() => useSwipeRow());
    act(() => result.current.onTouchStart(touch(300, 100)));
    act(() => result.current.onTouchMove(event(first)));

    act(() => result.current.onTouchStart(event(first, second)));
    act(() => result.current.onTouchMove(event(first, second)));
    expect(result.current.offset).toBe(60);

    // Оторвали второй — жест первого продолжается.
    act(() => result.current.onTouchEnd(event(first)));
    expect(result.current.dragging).toBe(true);

    // На экране снова два, оторвали ведущий: к оставшемуся строка не прыгает.
    act(() => result.current.onTouchMove(event(second)));
    expect(result.current.offset).toBe(60);
    act(() => result.current.onTouchEnd(event(second)));
    expect(result.current.open).toBe(true);
  });

  it('браузер забрал касание — строка возвращается, где была', () => {
    const { result } = renderHook(() => useSwipeRow());
    act(() => result.current.onTouchStart(touch(300, 100)));
    act(() => result.current.onTouchMove(event(first)));

    act(() => result.current.onTouchCancel());

    expect(result.current.offset).toBe(0);
    expect(result.current.dragging).toBe(false);
  });
});

describe('useSwipeRow — closeIfOpen/openRow (доступ без жеста)', () => {
  it('openRow открывает строку без касания', () => {
    const { result } = renderHook(() => useSwipeRow());

    act(() => result.current.openRow());

    expect(result.current.open).toBe(true);
    expect(result.current.offset).toBe(SWIPE_BUTTON_WIDTH);
  });

  it('closeIfOpen на открытой строке закрывает её и возвращает true', () => {
    const { result } = renderHook(() => useSwipeRow());
    act(() => result.current.openRow());

    let closed = false;
    act(() => {
      closed = result.current.closeIfOpen();
    });

    expect(closed).toBe(true);
    expect(result.current.open).toBe(false);
  });

  it('closeIfOpen на закрытой строке ничего не делает и возвращает false', () => {
    const { result } = renderHook(() => useSwipeRow());

    let closed = true;
    act(() => {
      closed = result.current.closeIfOpen();
    });

    expect(closed).toBe(false);
    expect(result.current.open).toBe(false);
  });
});

describe('useSwipeRow — disabled', () => {
  it('жест не начинается, пока disabled', () => {
    const { result } = renderHook(() => useSwipeRow(true));

    act(() => result.current.onTouchStart(touch(300, 100)));
    act(() => result.current.onTouchMove(touch(300 - SWIPE_BUTTON_WIDTH, 100)));

    expect(result.current.offset).toBe(0);
    expect(result.current.dragging).toBe(false);
  });
});
