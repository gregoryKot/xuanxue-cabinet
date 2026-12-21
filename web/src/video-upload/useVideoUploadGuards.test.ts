// Охрана страницы работает по стору, а не по экрану (ADR-0205): хука загрузки в
// дереве нет вовсе, а загрузка из стора идёт.
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  installFakeWakeLock,
  removeFakeWakeLockAfterEach,
} from '../test-support/fakeWakeLock';
import { startPendingVideoUpload } from '../test-support/startPendingVideoUpload';
import { useVideoUploadGuards } from './useVideoUploadGuards';
import { cancelVideoUpload, getVideoUploadState } from './videoUploadStore';

removeFakeWakeLockAfterEach();

function closeTab(): Event {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event;
}

describe('useVideoUploadGuards', () => {
  it('идёт загрузка из стора — вкладку переспросят и экран держат; после отмены — нет', () => {
    const wakeLock = installFakeWakeLock();
    renderHook(() => useVideoUploadGuards());
    expect(closeTab().defaultPrevented).toBe(false);

    act(() => startPendingVideoUpload('g1'));
    expect(closeTab().defaultPrevented).toBe(true);
    expect(wakeLock.request).toHaveBeenCalledTimes(1);

    act(() => cancelVideoUpload('g1'));
    expect(closeTab().defaultPrevented).toBe(false);
  });

  it('сеть вернулась (online) — паузы снимаются, загрузка не сломана', () => {
    renderHook(() => useVideoUploadGuards());
    act(() => startPendingVideoUpload('g2'));

    act(() => {
      window.dispatchEvent(new Event('online'));
    });

    expect(getVideoUploadState('g2').phase).toBe('uploading');
  });

  it('слушатель online снимается вместе со стражем', () => {
    const { unmount } = renderHook(() => useVideoUploadGuards());
    unmount();

    expect(() => window.dispatchEvent(new Event('online'))).not.toThrow();
  });
});
