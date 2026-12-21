import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type * as HttpModule from '../api/http';
import { ApiError } from '../api/http';
import { mockedApiFetch, resetApiFetchBetweenTests } from '../test-support/apiFetchMock';
import { useRecordingShareLink } from './useRecordingShareLink';

vi.mock('../api/http', async () => {
  const actual = await vi.importActual<typeof HttpModule>('../api/http');
  return { ...actual, apiFetch: vi.fn() };
});

resetApiFetchBetweenTests();

const SHARE_PATH = '/lesson-videos/v1/share-link';
const TOKEN = 'a'.repeat(32);

function renderShare() {
  return renderHook(() => useRecordingShareLink('v1', 'l1'));
}

describe('useRecordingShareLink', () => {
  it('читает состояние ссылки видео', async () => {
    mockedApiFetch.mockResolvedValue({ token: null, views: 3 });

    const { result } = renderShare();

    await waitFor(() => expect(result.current.share).toEqual({ token: null, views: 3 }));
    expect(mockedApiFetch).toHaveBeenCalledWith(
      SHARE_PATH,
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('open шлёт lessonId и кладёт токен в состояние без нового GET', async () => {
    mockedApiFetch.mockResolvedValueOnce({ token: null, views: 0 });
    const { result } = renderShare();
    await waitFor(() => expect(result.current.share).not.toBeNull());
    mockedApiFetch.mockResolvedValueOnce({ token: TOKEN, views: 0 });

    await act(() => result.current.open());

    expect(mockedApiFetch).toHaveBeenLastCalledWith(
      SHARE_PATH,
      expect.objectContaining({ method: 'POST', body: { lessonId: 'l1' } }),
    );
    expect(result.current.share).toEqual({ token: TOKEN, views: 0 });
    expect(mockedApiFetch).toHaveBeenCalledTimes(2);
  });

  it('409 при открытии — текст сервера, ссылка остаётся закрытой', async () => {
    mockedApiFetch.mockResolvedValueOnce({ token: null, views: 0 });
    const { result } = renderShare();
    await waitFor(() => expect(result.current.share).not.toBeNull());
    mockedApiFetch.mockRejectedValueOnce(
      new ApiError('Эта запись не из этого занятия.', 409, 'conflict'),
    );

    await act(() => result.current.open());

    expect(result.current.actionError).toBe('Эта запись не из этого занятия.');
    expect(result.current.share?.token).toBeNull();
  });

  it('close снимает токен и оставляет число запусков', async () => {
    mockedApiFetch.mockResolvedValueOnce({ token: TOKEN, views: 7 });
    const { result } = renderShare();
    await waitFor(() => expect(result.current.share?.token).toBe(TOKEN));
    mockedApiFetch.mockResolvedValueOnce(undefined);

    await act(() => result.current.close());

    expect(mockedApiFetch).toHaveBeenLastCalledWith(
      SHARE_PATH,
      expect.objectContaining({ method: 'DELETE' }),
    );
    expect(result.current.share).toEqual({ token: null, views: 7 });
  });

  it('сбой закрытия без текста от сервера — общий текст, ссылка осталась открытой', async () => {
    mockedApiFetch.mockResolvedValueOnce({ token: TOKEN, views: 1 });
    const { result } = renderShare();
    await waitFor(() => expect(result.current.share?.token).toBe(TOKEN));
    mockedApiFetch.mockRejectedValueOnce(new Error('сеть'));

    await act(() => result.current.close());

    expect(result.current.actionError).toBe(
      'Не удалось закрыть доступ. Попробуйте ещё раз.',
    );
    expect(result.current.share?.token).toBe(TOKEN);
  });
});
