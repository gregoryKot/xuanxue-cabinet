import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as HttpModule from '../api/http';
import { mockedApiFetch, resetApiFetchBetweenTests } from '../test-support/apiFetchMock';
import { RecordingShareLink } from './RecordingShareLink';

vi.mock('../api/http', async () => {
  const actual = await vi.importActual<typeof HttpModule>('../api/http');
  return { ...actual, apiFetch: vi.fn() };
});

resetApiFetchBetweenTests();

const TOKEN = 'a'.repeat(32);
const URL_ON_SITE = `${window.location.origin}/r/${TOKEN}`;
const writeText = vi.fn<(text: string) => Promise<void>>();

beforeEach(() => {
  writeText.mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText },
    configurable: true,
  });
});

afterEach(() => {
  writeText.mockReset();
});

function renderBlock() {
  // Роутер с историей нужен диалогу подтверждения: он закрывается «Назад»
  // (useHistorySheet).
  return render(
    <MemoryRouter initialEntries={['/hub', '/lessons']} initialIndex={1}>
      <RecordingShareLink videoId="v1" lessonId="l1" />
    </MemoryRouter>,
  );
}

describe('RecordingShareLink', () => {
  it('закрытая ссылка: объяснение до действия и одна кнопка «Открыть доступ по ссылке»', async () => {
    mockedApiFetch.mockResolvedValue({ token: null, views: 0 });

    renderBlock();

    expect(
      await screen.findByRole('button', { name: 'Открыть доступ по ссылке' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/без входа в кабинет/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Ссылка на запись')).not.toBeInTheDocument();
  });

  it('открыть: появляется полный адрес в поле только для чтения и число запусков', async () => {
    mockedApiFetch.mockResolvedValueOnce({ token: null, views: 0 });
    renderBlock();
    mockedApiFetch.mockResolvedValueOnce({ token: TOKEN, views: 0 });

    fireEvent.click(
      await screen.findByRole('button', { name: 'Открыть доступ по ссылке' }),
    );

    const field = await screen.findByLabelText('Ссылка на запись');
    expect(field).toHaveValue(URL_ON_SITE);
    expect(field).toHaveAttribute('readonly');
    expect(screen.getByText('По ссылке пока не смотрели')).toBeInTheDocument();
  });

  it('«Скопировать» кладёт адрес в буфер и объявляет «Скопировано»', async () => {
    mockedApiFetch.mockResolvedValue({ token: TOKEN, views: 2 });
    renderBlock();

    fireEvent.click(await screen.findByRole('button', { name: 'Скопировать' }));

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Скопировано'),
    );
    expect(writeText).toHaveBeenCalledWith(URL_ON_SITE);
    expect(screen.getByText('По ссылке смотрели 2 раза')).toBeInTheDocument();
  });

  it('«Закрыть доступ» просит подтверждения с честным текстом и только потом закрывает', async () => {
    mockedApiFetch.mockResolvedValueOnce({ token: TOKEN, views: 4 });
    renderBlock();
    fireEvent.click(await screen.findByRole('button', { name: 'Закрыть доступ' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Ссылка перестанет открываться/)).toBeInTheDocument();
    expect(within(dialog).getByText(/досмотрит ещё/)).toBeInTheDocument();
    expect(mockedApiFetch).toHaveBeenCalledTimes(1);

    mockedApiFetch.mockResolvedValueOnce(undefined);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Закрыть доступ' }));

    expect(
      await screen.findByRole('button', { name: 'Открыть доступ по ссылке' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('сбой чтения состояния — баннер с повтором, а не пустой блок', async () => {
    mockedApiFetch.mockRejectedValueOnce(new Error('сеть'));
    renderBlock();

    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось узнать');
    mockedApiFetch.mockResolvedValueOnce({ token: null, views: 0 });
    fireEvent.click(screen.getByRole('button', { name: 'Попробовать ещё раз' }));

    expect(
      await screen.findByRole('button', { name: 'Открыть доступ по ссылке' }),
    ).toBeInTheDocument();
  });
});
