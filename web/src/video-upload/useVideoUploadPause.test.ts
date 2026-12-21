// Пауза «Связь пропала…» через настоящий markWaiting хука: оборванная часть на
// экране не остаётся (inFlightBytes и оценка сброшены), показаны только принятые байты.
import { renderHook, waitFor, act } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ANSWER_VIDEO_LIMITS, ANSWER_VIDEO_TOO_LARGE_MESSAGE } from '@xuanxue/shared';
import { ApiError } from '../api/http';
import {
  fakeSessionUpTo,
  makeFakeTransport,
  type FakeUploadResult,
} from '../test-support/fakeVideoTransport';
import { removeFakeWakeLockAfterEach } from '../test-support/fakeWakeLock';
import { useVideoUpload } from './useVideoUpload';

removeFakeWakeLockAfterEach();

describe('useVideoUpload — пауза после сбоя части', () => {
  it('в waiting нет байтов оборванной части и оценки, принятые остаются', async () => {
    let attempts = 0;
    const transport = makeFakeTransport({
      uploadPart: (_id, part, _body, request) => {
        if (part === 2 && attempts === 0) {
          attempts += 1;
          request.onUploadProgress?.(6);
          return Promise.reject(new ApiError('Нет связи.', 0, 'network'));
        }
        return Promise.resolve(fakeSessionUpTo(part));
      },
    });
    const { result } = renderHook(() =>
      useVideoUpload<FakeUploadResult>({
        createTransport: () => transport,
        onDone: vi.fn(),
        maxBytes: ANSWER_VIDEO_LIMITS.maxBytes,
        tooLargeMessage: ANSWER_VIDEO_TOO_LARGE_MESSAGE,
        sleep: () => new Promise(() => {}),
        canCompress: false,
      }),
    );

    act(() => result.current.selectFile(new File([new Uint8Array(20)], 'a.mp4')));
    await waitFor(() => expect(result.current.state.phase).toBe('waiting'));

    expect(result.current.state.inFlightBytes).toBe(0);
    expect(result.current.state.etaSeconds).toBeNull();
    expect(result.current.state.confirmedBytes).toBe(8);
    act(() => result.current.cancel());
  });
});
