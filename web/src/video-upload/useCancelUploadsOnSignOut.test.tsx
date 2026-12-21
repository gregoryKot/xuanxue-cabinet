// Конец сессии (выход, 401, другой аккаунт) обрывает все загрузки видео (ADR-0205).
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { MeDto } from '@xuanxue/shared';
import { startPendingVideoUpload } from '../test-support/startPendingVideoUpload';
import { useCancelUploadsOnSignOut } from './useCancelUploadsOnSignOut';
import { entries } from './videoUploadStore';

let currentMe: Pick<MeDto, 'id'> | null = null;
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ me: currentMe }) }));

function renderWith(me: Pick<MeDto, 'id'> | null) {
  currentMe = me;
  const view = renderHook(() => useCancelUploadsOnSignOut());
  return {
    signInAs: (next: Pick<MeDto, 'id'> | null) => {
      currentMe = next;
      view.rerender();
    },
  };
}

describe('useCancelUploadsOnSignOut', () => {
  it('выход (me → null) обрывает загрузки и чистит стор', () => {
    const view = renderWith({ id: 'u1' });
    startPendingVideoUpload('s1');

    view.signInAs(null);

    expect(entries.size).toBe(0);
  });

  it('вход под другим аккаунтом обрывает чужие загрузки', () => {
    const view = renderWith({ id: 'u1' });
    startPendingVideoUpload('s2');

    view.signInAs({ id: 'u2' });

    expect(entries.size).toBe(0);
  });

  it('первый вход (null → id) и обновление того же аккаунта загрузок не трогают', () => {
    const view = renderWith(null);
    startPendingVideoUpload('s3');

    view.signInAs({ id: 'u1' });
    view.signInAs({ id: 'u1' });

    expect(entries.size).toBe(1);
  });
});
