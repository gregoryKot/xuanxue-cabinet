import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STALL_LOADING_MS, STALL_SLOW_MS, useStallLevel } from './useStallLevel';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function advance(ms: number): void {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

describe('useStallLevel', () => {
  it('короткая заминка молчит, потом «loading», потом «slow»', () => {
    const hook = renderHook(({ isWaiting }) => useStallLevel(isWaiting), {
      initialProps: { isWaiting: true },
    });

    advance(STALL_LOADING_MS - 1);
    expect(hook.result.current).toBe('none');
    advance(1);
    expect(hook.result.current).toBe('loading');
    advance(STALL_SLOW_MS - STALL_LOADING_MS);
    expect(hook.result.current).toBe('slow');
  });

  it('данные пришли — сразу «none», а новое ожидание начинает отсчёт заново', () => {
    const hook = renderHook(({ isWaiting }) => useStallLevel(isWaiting), {
      initialProps: { isWaiting: true },
    });
    advance(STALL_SLOW_MS);
    expect(hook.result.current).toBe('slow');

    hook.rerender({ isWaiting: false });
    expect(hook.result.current).toBe('none');
    hook.rerender({ isWaiting: true });

    expect(hook.result.current).toBe('none');
  });
});
