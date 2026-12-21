// Блок «ссылка без входа» (ADR-0204) в списке записей: только у записи-файла и
// только там, где известно занятие.
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type * as HttpModule from '../api/http';
import { mockedApiFetch, resetApiFetchBetweenTests } from '../test-support/apiFetchMock';
import { RecordingList } from './RecordingList';

vi.mock('../api/http', async () => {
  const actual = await vi.importActual<typeof HttpModule>('../api/http');
  return { ...actual, apiFetch: vi.fn() };
});

resetApiFetchBetweenTests();

describe('RecordingList — ссылка без входа', () => {
  it('у записи с файлом и известным занятием — кнопка и запрос состояния по видео', async () => {
    mockedApiFetch.mockResolvedValue({ token: null, views: 0 });

    render(
      <RecordingList
        lessonId="l1"
        recordings={[{ id: 'r1', title: 'Занятие', videoId: 'v1' }]}
      />,
    );

    expect(
      await screen.findByRole('button', { name: 'Открыть доступ по ссылке' }),
    ).toBeInTheDocument();
    expect(mockedApiFetch).toHaveBeenCalledWith(
      '/lesson-videos/v1/share-link',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('без занятия или без файла блока нет и в сеть никто не ходит', () => {
    render(
      <>
        <RecordingList recordings={[{ id: 'r1', title: 'Файл', videoId: 'v1' }]} />
        <RecordingList
          lessonId="l1"
          recordings={[{ id: 'r2', title: 'Ссылка', url: 'https://youtu.be/1' }]}
        />
      </>,
    );

    expect(
      screen.queryByRole('button', { name: 'Открыть доступ по ссылке' }),
    ).not.toBeInTheDocument();
    expect(mockedApiFetch).not.toHaveBeenCalled();
  });
});
