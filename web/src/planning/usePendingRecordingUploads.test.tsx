// Хук незаконченных загрузок записи: отмена до того, как список успел загрузиться
// (ADR-0087: список правим локально, а не перечитываем).
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type * as HttpModule from '../api/http';
import { resetApiFetchBetweenTests } from '../test-support/apiFetchMock';
import { mockApiByRoute } from '../test-support/mockApiByRoute';
import { usePendingRecordingUploads } from './usePendingRecordingUploads';

vi.mock('../api/http', async () => {
  const actual = await vi.importActual<typeof HttpModule>('../api/http');
  return { ...actual, apiFetch: vi.fn() };
});

resetApiFetchBetweenTests();

describe('usePendingRecordingUploads', () => {
  it('отмена до ответа списка не падает и ничего не придумывает', async () => {
    mockApiByRoute({
      'GET /recording-uploads': new Promise(() => {}),
      'DELETE /recording-uploads/u1': undefined,
    });
    const { result } = renderHook(() => usePendingRecordingUploads('l1'));

    await act(() => result.current.remove('u1'));

    expect(result.current.pending).toBeNull();
    expect(result.current.removeError).toBeNull();
  });
});
