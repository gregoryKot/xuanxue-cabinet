// Конец сессии (выход, 401, другой аккаунт) обрывает все загрузки видео (ADR-0205).
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { MeDto } from '@xuanxue/shared';
import type { AuthStatus } from '../auth/AuthProvider';
import { startPendingVideoUpload } from '../test-support/startPendingVideoUpload';
import { useCancelUploadsOnSignOut } from './useCancelUploadsOnSignOut';
import { countVideoUploadEntries } from './videoUploadStore';

let currentMe: Pick<MeDto, 'id'> | null = null;
let currentStatus: AuthStatus = 'ok';
vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({ me: currentMe, status: currentStatus }),
}));

function renderWith(me: Pick<MeDto, 'id'> | null) {
  currentMe = me;
  currentStatus = me ? 'ok' : 'loading';
  const view = renderHook(() => useCancelUploadsOnSignOut());
  const change = (next: Pick<MeDto, 'id'> | null, status: AuthStatus) => {
    currentMe = next;
    currentStatus = status;
    view.rerender();
  };
  return {
    signInAs: (next: Pick<MeDto, 'id'> | null) => change(next, next ? 'ok' : 'guest'),
    change,
  };
}

describe('useCancelUploadsOnSignOut', () => {
  it('выход (статус guest) обрывает загрузки и чистит стор', () => {
    const view = renderWith({ id: 'u1' });
    startPendingVideoUpload('s1');

    view.signInAs(null);

    expect(countVideoUploadEntries()).toBe(0);
  });

  it('вход под другим аккаунтом обрывает чужие загрузки', () => {
    const view = renderWith({ id: 'u1' });
    startPendingVideoUpload('s2');

    view.signInAs({ id: 'u2' });

    expect(countVideoUploadEntries()).toBe(0);
  });

  it('первый вход (null → id) и обновление того же аккаунта загрузок не трогают', () => {
    const view = renderWith(null);
    startPendingVideoUpload('s3');

    view.signInAs({ id: 'u1' });
    view.signInAs({ id: 'u1' });

    expect(countVideoUploadEntries()).toBe(1);
  });

  // Сетевой сбой или 5xx при перечитывании сессии обнуляют `me`, но это не выход:
  // загрузка рассчитана пережить потерю связи (ADR-0137).
  it('сбой сети при перечитывании сессии загрузки не обрывает', () => {
    const view = renderWith({ id: 'u1' });
    startPendingVideoUpload('s4');

    view.change(null, 'loading');
    view.change(null, 'offline');
    view.change(null, 'blocked');
    view.change({ id: 'u1' }, 'ok');

    expect(countVideoUploadEntries()).toBe(1);
  });

  it('другой аккаунт после сбоя сети всё равно обрывает чужие загрузки', () => {
    const view = renderWith({ id: 'u1' });
    startPendingVideoUpload('s5');

    view.change(null, 'offline');
    view.change({ id: 'u2' }, 'ok');

    expect(countVideoUploadEntries()).toBe(0);
  });
});
