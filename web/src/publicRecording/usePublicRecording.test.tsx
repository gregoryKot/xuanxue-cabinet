import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PUBLIC_RECORDING_NOT_FOUND_MESSAGE } from '@xuanxue/shared';
import type * as HttpModule from '../api/http';
import { ApiError } from '../api/http';
import { mockedApiFetch, resetApiFetchBetweenTests } from '../test-support/apiFetchMock';
import { RECORDING_LOAD_FAILED_MESSAGE, usePublicRecording } from './usePublicRecording';

vi.mock('../api/http', async () => {
  const actual = await vi.importActual<typeof HttpModule>('../api/http');
  return { ...actual, apiFetch: vi.fn() };
});

resetApiFetchBetweenTests();

const TOKEN = 'a'.repeat(32);
const RECORDING = {
  title: '',
  className: 'Цигун',
  topic: '',
  startsAt: '2026-11-08T17:00:00.000Z',
  hasPoster: false,
};

describe('usePublicRecording', () => {
  it('токен не по формату — сразу notFound, без запроса в сеть', () => {
    const { result } = renderHook(() => usePublicRecording('мусор'));

    expect(result.current.state).toEqual({
      status: 'notFound',
      message: PUBLIC_RECORDING_NOT_FOUND_MESSAGE,
    });
    expect(mockedApiFetch).not.toHaveBeenCalled();
  });

  it('метаданные приходят — ready', async () => {
    mockedApiFetch.mockResolvedValue(RECORDING);

    const { result } = renderHook(() => usePublicRecording(TOKEN));

    expect(result.current.state.status).toBe('loading');
    await waitFor(() =>
      expect(result.current.state).toEqual({ status: 'ready', recording: RECORDING }),
    );
    expect(mockedApiFetch).toHaveBeenCalledWith(
      `/public/recordings/${TOKEN}`,
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('404 — notFound с текстом из конверта ошибки', async () => {
    mockedApiFetch.mockRejectedValue(new ApiError('Ссылка закрыта.', 404, 'not_found'));

    const { result } = renderHook(() => usePublicRecording(TOKEN));

    await waitFor(() =>
      expect(result.current.state).toEqual({
        status: 'notFound',
        message: 'Ссылка закрыта.',
      }),
    );
  });

  it('сбой сети — error, «ещё раз» перезагружает', async () => {
    mockedApiFetch.mockRejectedValueOnce(new Error('сеть'));
    mockedApiFetch.mockResolvedValueOnce(RECORDING);

    const { result } = renderHook(() => usePublicRecording(TOKEN));
    await waitFor(() =>
      expect(result.current.state).toEqual({
        status: 'error',
        message: RECORDING_LOAD_FAILED_MESSAGE,
      }),
    );

    act(() => result.current.retry());

    await waitFor(() => expect(result.current.state.status).toBe('ready'));
  });

  it('countView шлёт POST …/views и молчит, даже если запрос упал', async () => {
    mockedApiFetch.mockResolvedValueOnce(RECORDING);
    const { result } = renderHook(() => usePublicRecording(TOKEN));
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    mockedApiFetch.mockRejectedValueOnce(new Error('лимит'));

    act(() => result.current.countView());

    expect(mockedApiFetch).toHaveBeenLastCalledWith(
      `/public/recordings/${TOKEN}/views`,
      expect.objectContaining({ method: 'POST' }),
    );
  });
});
