import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PUBLIC_RECORDING_BAD_ADDRESS_MESSAGE } from '@xuanxue/shared';
import type * as HttpModule from '../api/http';
import { ApiError } from '../api/http';
import {
  mockApiByPath,
  mockedApiFetch,
  resetApiFetchBetweenTests,
} from '../test-support/apiFetchMock';
import { RECORDING_LOAD_FAILED_MESSAGE, usePublicRecording } from './usePublicRecording';

vi.mock('../api/http', async () => {
  const actual = await vi.importActual<typeof HttpModule>('../api/http');
  return { ...actual, apiFetch: vi.fn() };
});

resetApiFetchBetweenTests();

const TOKEN = 'a'.repeat(32);
const RECORDING_PATH = `/public/recordings/${TOKEN}`;
const VIEWS_PATH = `${RECORDING_PATH}/views`;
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
      message: PUBLIC_RECORDING_BAD_ADDRESS_MESSAGE,
    });
    expect(mockedApiFetch).not.toHaveBeenCalled();
  });

  it('метаданные приходят — ready', async () => {
    mockApiByPath({ [RECORDING_PATH]: RECORDING });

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
    mockApiByPath({
      [RECORDING_PATH]: new ApiError('Ссылка закрыта.', 404, 'not_found'),
    });

    const { result } = renderHook(() => usePublicRecording(TOKEN));

    await waitFor(() =>
      expect(result.current.state).toEqual({
        status: 'notFound',
        message: 'Ссылка закрыта.',
      }),
    );
  });

  it('сбой сети — error, «ещё раз» перезагружает', async () => {
    mockApiByPath({ [RECORDING_PATH]: new Error('сеть') });

    const { result } = renderHook(() => usePublicRecording(TOKEN));
    await waitFor(() =>
      expect(result.current.state).toEqual({
        status: 'error',
        message: RECORDING_LOAD_FAILED_MESSAGE,
      }),
    );

    mockApiByPath({ [RECORDING_PATH]: RECORDING });
    act(() => result.current.retry());

    await waitFor(() => expect(result.current.state.status).toBe('ready'));
  });

  it('countView шлёт POST …/views и молчит, даже если запрос упал', async () => {
    // Длинный путь первым: mockApiByPath берёт первое совпадение по префиксу.
    mockApiByPath({ [VIEWS_PATH]: new Error('лимит'), [RECORDING_PATH]: RECORDING });
    const { result } = renderHook(() => usePublicRecording(TOKEN));
    await waitFor(() => expect(result.current.state.status).toBe('ready'));

    act(() => result.current.countView());

    expect(mockedApiFetch).toHaveBeenLastCalledWith(
      `/public/recordings/${TOKEN}/views`,
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('recheck: 404 переводит страницу в notFound, обрыв связи — оставляет запись', async () => {
    mockApiByPath({ [RECORDING_PATH]: RECORDING });
    const { result } = renderHook(() => usePublicRecording(TOKEN));
    await waitFor(() => expect(result.current.state.status).toBe('ready'));

    mockApiByPath({ [RECORDING_PATH]: new Error('сеть') });
    act(() => result.current.recheck());
    await waitFor(() => expect(mockedApiFetch).toHaveBeenCalledTimes(2));
    expect(result.current.state.status).toBe('ready');

    mockApiByPath({
      [RECORDING_PATH]: new ApiError('Ссылка закрыта.', 404, 'not_found'),
    });
    act(() => result.current.recheck());
    await waitFor(() => expect(result.current.state.status).toBe('notFound'));
  });
});
