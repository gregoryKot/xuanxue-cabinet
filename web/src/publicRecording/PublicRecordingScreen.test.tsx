import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { PUBLIC_RECORDING_NOT_FOUND_MESSAGE } from '@xuanxue/shared';
import type * as HttpModule from '../api/http';
import { ApiError } from '../api/http';
import { mockedApiFetch, resetApiFetchBetweenTests } from '../test-support/apiFetchMock';
import { stubViewerTimeZone } from '../test-support/viewerTimeZone';
import PublicRecordingScreen from './PublicRecordingScreen';
import { RECORDING_LOAD_FAILED_MESSAGE } from './usePublicRecording';

vi.mock('../api/http', async () => {
  const actual = await vi.importActual<typeof HttpModule>('../api/http');
  return { ...actual, apiFetch: vi.fn() };
});

resetApiFetchBetweenTests();
stubViewerTimeZone('Asia/Jerusalem');

const TOKEN = 'Ab_-'.repeat(8);
const RECORDING = {
  title: 'Занятие целиком',
  className: 'Тайцзи для начинающих',
  topic: 'Передача веса',
  startsAt: '2026-11-08T17:00:00.000Z',
  hasPoster: true,
};

function renderAt(token: string) {
  return render(
    <MemoryRouter initialEntries={[`/r/${token}`]}>
      <Routes>
        <Route path="/r/:token" element={<PublicRecordingScreen />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('PublicRecordingScreen', () => {
  it('готовая запись: заголовок, тема, дата в поясе зрителя и плеер файла', async () => {
    mockedApiFetch.mockResolvedValue(RECORDING);

    const { container } = renderAt(TOKEN);

    expect(
      await screen.findByRole('heading', { name: 'Тайцзи для начинающих' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Передача веса')).toBeInTheDocument();
    expect(screen.getByText('Вс, 8 ноября, 19:00')).toBeInTheDocument();
    expect(screen.getByText('Занятие целиком')).toBeInTheDocument();
    const video = container.querySelector('video');
    expect(video).toHaveAttribute('src', `/api/public/recordings/${TOKEN}/video`);
    expect(video).toHaveAttribute(
      'poster',
      `/api/public/recordings/${TOKEN}/video/poster`,
    );
    expect(document.title).toBe('Тайцзи для начинающих — Сюань-Сюэ');
    expect(document.title).not.toContain(TOKEN);
  });

  it('первый запуск просмотра шлёт ровно один POST …/views', async () => {
    mockedApiFetch.mockResolvedValue(RECORDING);
    const { container } = renderAt(TOKEN);
    await screen.findByRole('heading', { name: 'Тайцзи для начинающих' });
    const video = container.querySelector('video');
    if (!video) throw new Error('нет video');

    fireEvent.playing(video);
    fireEvent.playing(video);

    const viewCalls = mockedApiFetch.mock.calls.filter(
      ([path]) => path === `/public/recordings/${TOKEN}/views`,
    );
    expect(viewCalls).toHaveLength(1);
  });

  it('пустые тема и название записи на странице не рисуются; до ответа заголовка нет', async () => {
    mockedApiFetch.mockResolvedValue({ ...RECORDING, title: '', topic: '' });

    renderAt(TOKEN);

    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    await screen.findByRole('heading', { name: 'Тайцзи для начинающих' });
    expect(screen.queryByText('Занятие целиком')).not.toBeInTheDocument();
    expect(screen.queryByText('Передача веса')).not.toBeInTheDocument();
  });

  it('мусор вместо токена — «ссылка не подошла» без запроса в сеть', () => {
    renderAt('мусор');

    expect(
      screen.getByRole('heading', { name: 'Ссылка не подошла' }),
    ).toBeInTheDocument();
    expect(screen.getByText(PUBLIC_RECORDING_NOT_FOUND_MESSAGE)).toBeInTheDocument();
    expect(mockedApiFetch).not.toHaveBeenCalled();
  });

  it('404 — текст из ответа сервера', async () => {
    mockedApiFetch.mockRejectedValue(
      new ApiError(PUBLIC_RECORDING_NOT_FOUND_MESSAGE, 404, 'not_found'),
    );

    renderAt(TOKEN);

    expect(
      await screen.findByText(PUBLIC_RECORDING_NOT_FOUND_MESSAGE),
    ).toBeInTheDocument();
  });

  it('сбой сети — сообщение и «Попробовать ещё раз», повтор открывает запись', async () => {
    mockedApiFetch.mockRejectedValueOnce(new Error('сеть'));
    mockedApiFetch.mockResolvedValueOnce(RECORDING);

    renderAt(TOKEN);
    expect(await screen.findByText(RECORDING_LOAD_FAILED_MESSAGE)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Попробовать ещё раз' }));

    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'Тайцзи для начинающих' }),
      ).toBeInTheDocument(),
    );
  });

  it('внизу — ссылка на главную кабинета', async () => {
    mockedApiFetch.mockResolvedValue(RECORDING);

    renderAt(TOKEN);

    expect(
      await screen.findByRole('link', { name: 'Открыть кабинет школы' }),
    ).toHaveAttribute('href', '/');
  });
});
