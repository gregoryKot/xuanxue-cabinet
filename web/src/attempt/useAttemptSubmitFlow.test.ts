import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/http';
import { startPendingVideoUpload } from '../test-support/startPendingVideoUpload';
import { cancelVideoUpload } from '../video-upload/videoUploadStore';
import { attemptUploadKey } from './attemptUploadKey';
import {
  FLUSH_ERROR_MESSAGE,
  UPLOAD_IN_PROGRESS_MESSAGE,
  useAttemptSubmitFlow,
} from './useAttemptSubmitFlow';

describe('useAttemptSubmitFlow', () => {
  it('flush прошёл — зовётся onSubmit, ошибки нет', async () => {
    const flush = vi.fn().mockResolvedValue(undefined);
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useAttemptSubmitFlow('a1', flush, onSubmit));

    await act(() => result.current.handleSubmit());

    expect(flush).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(result.current.flushError).toBeNull();
    expect(result.current.flushing).toBe(false);
  });

  it('flush упал — ошибка словами, onSubmit не зовётся', async () => {
    const flush = vi.fn().mockRejectedValue(new Error('сеть'));
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useAttemptSubmitFlow('a1', flush, onSubmit));

    await act(() => result.current.handleSubmit());

    expect(onSubmit).not.toHaveBeenCalled();
    expect(result.current.flushError).toEqual({ message: FLUSH_ERROR_MESSAGE });
    expect(result.current.flushing).toBe(false);
  });

  it('flush отверг сервер (429, «уже сдана») — его текст, не «проверьте интернет»', async () => {
    const flush = vi
      .fn()
      .mockRejectedValue(new ApiError('Слишком много запросов', 429, 'rate_limited'));
    const { result } = renderHook(() => useAttemptSubmitFlow('a1', flush, vi.fn()));

    await act(() => result.current.handleSubmit());

    expect(result.current.flushError).toEqual({ message: 'Слишком много запросов' });
  });

  // Аудит 2026-10-01 (H): «Отправить» размонтировало блок загрузки видео и
  // рвало её молча.
  it('видео ещё грузится — отказ словами до flush и submit', async () => {
    startPendingVideoUpload(attemptUploadKey('a1', 'q3'));
    const flush = vi.fn().mockResolvedValue(undefined);
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useAttemptSubmitFlow('a1', flush, onSubmit));

    await act(() => result.current.handleSubmit());

    expect(flush).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(result.current.flushError).toEqual({ message: UPLOAD_IN_PROGRESS_MESSAGE });

    cancelVideoUpload(attemptUploadKey('a1', 'q3'));
    await act(() => result.current.handleSubmit());
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(result.current.flushError).toBeNull();
  });

  it('загрузка видео другой попытки отправку этой не держит', async () => {
    startPendingVideoUpload(attemptUploadKey('a2', 'q1'));
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() =>
      useAttemptSubmitFlow('a1', vi.fn().mockResolvedValue(undefined), onSubmit),
    );

    await act(() => result.current.handleSubmit());

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(result.current.flushError).toBeNull();
  });
});
