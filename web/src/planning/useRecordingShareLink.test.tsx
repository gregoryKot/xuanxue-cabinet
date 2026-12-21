import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type * as HttpModule from '../api/http';
import { ApiError } from '../api/http';
import { mockedApiFetch, resetApiFetchBetweenTests } from '../test-support/apiFetchMock';
import { SHARE_LINK_PATH, serveShareLink } from '../test-support/shareLinkServer';
import { useRecordingShareLink } from './useRecordingShareLink';

vi.mock('../api/http', async () => {
  const actual = await vi.importActual<typeof HttpModule>('../api/http');
  return { ...actual, apiFetch: vi.fn() };
});

resetApiFetchBetweenTests();

const TOKEN = 'a'.repeat(32);

function renderShare() {
  return renderHook(() => useRecordingShareLink('v1', 'l1'));
}

describe('useRecordingShareLink', () => {
  it('читает состояние ссылки видео', async () => {
    serveShareLink({ token: null, views: 3 });

    const { result } = renderShare();

    await waitFor(() => expect(result.current.share).toEqual({ token: null, views: 3 }));
    expect(mockedApiFetch).toHaveBeenCalledWith(
      SHARE_LINK_PATH,
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('open шлёт lessonId и кладёт токен в состояние без нового GET', async () => {
    serveShareLink({ token: null, views: 0 }, TOKEN);
    const { result } = renderShare();
    await waitFor(() => expect(result.current.share).not.toBeNull());

    let isOpened = false;
    await act(async () => {
      isOpened = await result.current.open();
    });

    expect(isOpened).toBe(true);
    expect(mockedApiFetch).toHaveBeenLastCalledWith(
      SHARE_LINK_PATH,
      expect.objectContaining({ method: 'POST', body: { lessonId: 'l1' } }),
    );
    expect(result.current.share).toEqual({ token: TOKEN, views: 0 });
    expect(mockedApiFetch).toHaveBeenCalledTimes(2);
  });

  it('409 при открытии — текст сервера, ссылка остаётся закрытой', async () => {
    const server = serveShareLink({ token: null, views: 0 });
    server.faults.post = new ApiError('Эта запись не из этого занятия.', 409, 'conflict');
    const { result } = renderShare();
    await waitFor(() => expect(result.current.share).not.toBeNull());

    let isOpened = true;
    await act(async () => {
      isOpened = await result.current.open();
    });

    expect(isOpened).toBe(false);
    expect(result.current.actionError).toBe('Эта запись не из этого занятия.');
    expect(result.current.share?.token).toBeNull();
  });

  it('close снимает токен и оставляет число запусков', async () => {
    serveShareLink({ token: TOKEN, views: 7 });
    const { result } = renderShare();
    await waitFor(() => expect(result.current.share?.token).toBe(TOKEN));

    await act(() => result.current.close());

    expect(mockedApiFetch).toHaveBeenLastCalledWith(
      SHARE_LINK_PATH,
      expect.objectContaining({ method: 'DELETE' }),
    );
    expect(result.current.share).toEqual({ token: null, views: 7 });
  });

  it('сбой закрытия без текста от сервера — общий текст, ссылка осталась открытой', async () => {
    const server = serveShareLink({ token: TOKEN, views: 1 });
    server.faults.delete = new Error('сеть');
    const { result } = renderShare();
    await waitFor(() => expect(result.current.share?.token).toBe(TOKEN));

    await act(() => result.current.close());

    expect(result.current.actionError).toBe(
      'Не удалось закрыть доступ. Попробуйте ещё раз.',
    );
    expect(result.current.share?.token).toBe(TOKEN);
  });

  it('close до того, как пришло состояние: ссылка закрыта, число запусков — 0', async () => {
    // GET никогда не отвечает: состояния нет, а DELETE проходит.
    mockedApiFetch.mockImplementation((_path: string, init?: { method?: string }) =>
      init?.method === 'DELETE' ? Promise.resolve(undefined) : new Promise(() => {}),
    );
    const { result } = renderShare();

    await act(() => result.current.close());

    expect(result.current.share).toEqual({ token: null, views: 0 });
  });
});
