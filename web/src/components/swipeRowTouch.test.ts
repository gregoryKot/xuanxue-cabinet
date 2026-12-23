// Решения жеста «смахнуть строку» — чистые функции (swipeRowTouch.ts).
import { describe, expect, it } from 'vitest';
import { findTouch, isOpenAfterRelease } from './swipeRowTouch';

const openThreshold = 48;

describe('isOpenAfterRelease', () => {
  it('быстрый смах решает направлением, а не путём', () => {
    expect(
      isOpenAfterRelease({ dx: -20, elapsedMs: 50, offset: 20, openThreshold }),
    ).toBe(true);
    expect(isOpenAfterRelease({ dx: 20, elapsedMs: 50, offset: 76, openThreshold })).toBe(
      false,
    );
  });

  it('медленный жест решает порогом пути', () => {
    expect(
      isOpenAfterRelease({ dx: -20, elapsedMs: 600, offset: 20, openThreshold }),
    ).toBe(false);
    expect(
      isOpenAfterRelease({ dx: -60, elapsedMs: 600, offset: 60, openThreshold }),
    ).toBe(true);
  });

  it('нулевое время — не бросок, решает путь', () => {
    expect(isOpenAfterRelease({ dx: -20, elapsedMs: 0, offset: 20, openThreshold })).toBe(
      false,
    );
  });
});

describe('findTouch', () => {
  it('находит палец по номеру, а не по месту в списке', () => {
    const touches = [{ identifier: 2 }, { identifier: 1 }];

    expect(findTouch(touches, 1)).toBe(touches[1]);
    expect(findTouch(touches, 3)).toBeUndefined();
  });
});
