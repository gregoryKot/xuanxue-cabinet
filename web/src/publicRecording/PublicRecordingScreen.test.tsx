import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PUBLIC_RECORDING_BAD_ADDRESS_MESSAGE,
  PUBLIC_RECORDING_NOT_FOUND_MESSAGE,
} from '@xuanxue/shared';
import type * as HttpModule from '../api/http';
import { ApiError } from '../api/http';
import {
  mockApiByPath,
  mockedApiFetch,
  resetApiFetchBetweenTests,
} from '../test-support/apiFetchMock';
import { stubViewerTimeZone } from '../test-support/viewerTimeZone';
import PublicRecordingScreen from './PublicRecordingScreen';
import { RECORDING_LOAD_FAILED_MESSAGE } from './usePublicRecording';

vi.mock('../api/http', async () => {
  const actual = await vi.importActual<typeof HttpModule>('../api/http');
  return { ...actual, apiFetch: vi.fn() };
});

resetApiFetchBetweenTests();

// Год в дате зависит от «сейчас»: часы стоят в 2026-м, чтобы тест не протух
// в январе. Таймеры настоящие — waitFor их ждёт.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-21T10:00:00.000Z'));
});
afterEach(() => {
  vi.useRealTimers();
});
stubViewerTimeZone('Asia/Jerusalem');

const TOKEN = 'Ab_-'.repeat(8);
const RECORDING_PATH = `/public/recordings/${TOKEN}`;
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

// Плеер подписывается на ошибки видео в эффекте, а `findBy…` может вернуться раньше него:
// testing-library ждёт `setTimeout(0)`, React гасит эффекты через `setImmediate`, порядок
// между ними не гарантирован. Под нагрузкой CI ошибка уходила в пустоту, и тест мигал на
// main (прогоны 50891021702 и 50911554827, 2026-12-21). Шлём ошибку, пока плеер не сдастся:
// от того, когда встала подписка, результат больше не зависит.
async function failPlayerUntil(
  video: HTMLVideoElement,
  assertion: () => void,
): Promise<void> {
  await waitFor(() => {
    fireEvent.error(video);
    assertion();
  });
}

describe('PublicRecordingScreen', () => {
  it('готовая запись: заголовок, тема, дата в поясе зрителя и плеер файла', async () => {
    mockApiByPath({ [RECORDING_PATH]: RECORDING });

    const { container } = renderAt(TOKEN);

    expect(
      await screen.findByRole('heading', { name: 'Тайцзи для начинающих' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Передача веса')).toBeInTheDocument();
    expect(screen.getByText('Вс, 8 ноября, 19:00')).toBeInTheDocument();
    expect(screen.getByText('Занятие целиком')).toBeInTheDocument();
    const video = container.querySelector('video');
    expect(video).toHaveAttribute('src', `/api/public/recordings/${TOKEN}/video`);
    expect(container.querySelector('img.xuanxue-player-frame')).toHaveAttribute(
      'src',
      `/api/public/recordings/${TOKEN}/video/poster`,
    );
    expect(screen.getByRole('button', { name: 'Смотреть запись' })).toBeInTheDocument();
    // Заголовок вкладки ставит пассивный эффект: ждём его, а не читаем сразу.
    await waitFor(() => expect(document.title).toBe('Тайцзи для начинающих — Сюань-Сюэ'));
    expect(document.title).not.toContain(TOKEN);
  });

  it('первый запуск просмотра шлёт ровно один POST …/views', async () => {
    mockApiByPath({ [RECORDING_PATH]: RECORDING });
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

  it('пустые тема и название записи на странице не рисуются', async () => {
    mockApiByPath({ [RECORDING_PATH]: { ...RECORDING, title: '', topic: '' } });

    renderAt(TOKEN);

    await screen.findByRole('heading', { name: 'Тайцзи для начинающих' });
    expect(screen.queryByText('Занятие целиком')).not.toBeInTheDocument();
    expect(screen.queryByText('Передача веса')).not.toBeInTheDocument();
  });

  it('пока запись грузится, на странице уже есть заголовок первого уровня', () => {
    mockedApiFetch.mockReturnValue(new Promise(() => {}));

    renderAt(TOKEN);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Запись занятия' }),
    ).toBeInTheDocument();
  });

  it('занятие не этого года — год в дате', async () => {
    mockApiByPath({
      [RECORDING_PATH]: { ...RECORDING, startsAt: '2025-11-08T17:00:00.000Z' },
    });

    renderAt(TOKEN);

    expect(await screen.findByText('Сб, 8 ноября 2025, 19:00')).toBeInTheDocument();
  });

  it('у записи без кадра плеер не просит poster', async () => {
    mockApiByPath({ [RECORDING_PATH]: { ...RECORDING, hasPoster: false } });

    const { container } = renderAt(TOKEN);

    await screen.findByRole('heading', { name: 'Тайцзи для начинающих' });
    expect(container.querySelector('video')).not.toHaveAttribute('poster');
  });

  it('адрес не по формату — нейтральный заголовок и подсказка про полный адрес, без сети', () => {
    renderAt('мусор');

    expect(
      screen.getByRole('heading', { name: 'Запись по этой ссылке не открывается' }),
    ).toBeInTheDocument();
    expect(screen.getByText(PUBLIC_RECORDING_BAD_ADDRESS_MESSAGE)).toBeInTheDocument();
    expect(mockedApiFetch).not.toHaveBeenCalled();
  });

  it('404 — текст из ответа сервера', async () => {
    mockApiByPath({
      [RECORDING_PATH]: new ApiError(
        PUBLIC_RECORDING_NOT_FOUND_MESSAGE,
        404,
        'not_found',
      ),
    });

    renderAt(TOKEN);

    expect(
      await screen.findByText(PUBLIC_RECORDING_NOT_FOUND_MESSAGE),
    ).toBeInTheDocument();
  });

  it('ссылку закрыли, пока страница открыта: отказ плеера → «запись не открывается»', async () => {
    mockApiByPath({ [RECORDING_PATH]: RECORDING });
    const { container } = renderAt(TOKEN);
    await screen.findByRole('heading', { name: 'Тайцзи для начинающих' });
    const video = container.querySelector('video');
    if (!video) throw new Error('нет video');
    mockApiByPath({
      [RECORDING_PATH]: new ApiError(
        PUBLIC_RECORDING_NOT_FOUND_MESSAGE,
        404,
        'not_found',
      ),
    });
    Object.defineProperty(video, 'error', { value: { code: 4 }, configurable: true });
    video.load = vi.fn();

    await failPlayerUntil(video, () =>
      expect(
        screen.getByRole('heading', { name: 'Запись по этой ссылке не открывается' }),
      ).toBeInTheDocument(),
    );
    expect(container.querySelector('video')).not.toBeInTheDocument();
  });

  it('отказ плеера при обрыве связи страницу не трогает: запись остаётся на экране', async () => {
    mockApiByPath({ [RECORDING_PATH]: RECORDING });
    const { container } = renderAt(TOKEN);
    await screen.findByRole('heading', { name: 'Тайцзи для начинающих' });
    const video = container.querySelector('video');
    if (!video) throw new Error('нет video');
    mockApiByPath({ [RECORDING_PATH]: new Error('сеть') });
    Object.defineProperty(video, 'error', { value: { code: 4 }, configurable: true });
    video.load = vi.fn();

    await failPlayerUntil(video, () => expect(mockedApiFetch).toHaveBeenCalledTimes(2));
    // Перепроверка ссылки одна: лишние ошибки сдавшегося плеера её не повторяют.
    fireEvent.error(video);
    expect(mockedApiFetch).toHaveBeenCalledTimes(2);
    expect(
      screen.getByRole('heading', { name: 'Тайцзи для начинающих' }),
    ).toBeInTheDocument();
  });

  it('сбой сети — заголовок, сообщение и «Попробовать ещё раз», повтор открывает запись', async () => {
    mockApiByPath({ [RECORDING_PATH]: new Error('сеть') });

    renderAt(TOKEN);
    expect(await screen.findByText(RECORDING_LOAD_FAILED_MESSAGE)).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Запись занятия' }),
    ).toBeInTheDocument();
    mockApiByPath({ [RECORDING_PATH]: RECORDING });
    fireEvent.click(screen.getByRole('button', { name: 'Попробовать ещё раз' }));

    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'Тайцзи для начинающих' }),
      ).toBeInTheDocument(),
    );
  });

  it('внизу — ссылка на главную кабинета', async () => {
    mockApiByPath({ [RECORDING_PATH]: RECORDING });

    renderAt(TOKEN);

    expect(
      await screen.findByRole('link', { name: 'Открыть кабинет школы' }),
    ).toHaveAttribute('href', '/');
  });
});
