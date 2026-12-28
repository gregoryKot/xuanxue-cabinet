import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as HttpModule from '../api/http';
import { resetApiFetchBetweenTests } from '../test-support/apiFetchMock';
import { serveShareLink } from '../test-support/shareLinkServer';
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
    serveShareLink({ token: null, views: 0 });

    renderBlock();

    expect(
      await screen.findByRole('button', { name: 'Открыть доступ по ссылке' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/без входа в кабинет/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Ссылка без входа')).not.toBeInTheDocument();
  });

  it('открыть: полный адрес в поле только для чтения, фокус на поле, итог объявлен', async () => {
    serveShareLink({ token: null, views: 0 }, TOKEN);
    renderBlock();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Открыть доступ по ссылке' }),
    );

    const field = await screen.findByLabelText('Ссылка без входа');
    expect(field).toHaveValue(URL_ON_SITE);
    expect(field).toHaveAttribute('readonly');
    await waitFor(() => expect(field).toHaveFocus());
    expect(screen.getByText('Доступ по ссылке открыт')).toBeInTheDocument();
    expect(screen.getByText('По ссылке пока не смотрели')).toBeInTheDocument();
  });

  it('«Скопировать» кладёт адрес в буфер, подпись меняется, а объявление идёт в живой области', async () => {
    serveShareLink({ token: TOKEN, views: 2 });
    renderBlock();

    fireEvent.click(await screen.findByRole('button', { name: 'Скопировать' }));

    expect(
      await screen.findByRole('button', { name: 'Скопировано' }),
    ).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(URL_ON_SITE);
    expect(screen.getByText('Скопировано в буфер обмена')).toBeInTheDocument();
    expect(screen.getByText('По ссылке смотрели 2 раза')).toBeInTheDocument();
  });

  it('«Закрыть доступ» просит подтверждения, потом закрывает; фокус возвращается на «Открыть», итог объявлен', async () => {
    const server = serveShareLink({ token: TOKEN, views: 4 });
    renderBlock();
    fireEvent.click(await screen.findByRole('button', { name: 'Закрыть доступ' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Ссылка перестанет открываться/)).toBeInTheDocument();
    expect(within(dialog).getByText(/досмотрит ещё/)).toBeInTheDocument();
    expect(server.token).toBe(TOKEN);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Закрыть доступ' }));

    const openButton = await screen.findByRole('button', {
      name: 'Открыть доступ по ссылке',
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(openButton).toHaveFocus());
    expect(server.token).toBeNull();
    expect(screen.getByText('Доступ по ссылке закрыт')).toBeInTheDocument();
  });

  it('ссылка стоит в посте: это сказано, и перед закрытием — что сломается и пост', async () => {
    serveShareLink({ token: TOKEN, views: 0, inChannelPost: true });
    renderBlock();

    expect(await screen.findByText(/стоит в посте о записи/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Закрыть доступ' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Из поста в каналах/)).toBeInTheDocument();
  });

  it('открыли заново, а в посте прежняя ссылка — об этом сказано сразу', async () => {
    const server = serveShareLink({ token: null, views: 0 }, TOKEN);
    server.staleAfterPost = true;
    renderBlock();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Открыть доступ по ссылке' }),
    );

    expect(await screen.findByText(/стоит прежняя ссылка/)).toBeInTheDocument();
  });

  it('ссылки в посте нет: ни пометки, ни предупреждения о каналах', async () => {
    serveShareLink({ token: TOKEN, views: 0 });
    renderBlock();
    fireEvent.click(await screen.findByRole('button', { name: 'Закрыть доступ' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByText(/Из поста в каналах/)).not.toBeInTheDocument();
    expect(screen.queryByText(/стоит в посте/)).not.toBeInTheDocument();
  });

  it('сбой закрытия: ссылка остаётся открытой, показан текст сбоя, объявления «закрыт» нет', async () => {
    const server = serveShareLink({ token: TOKEN, views: 1 });
    server.faults.delete = new Error('сеть');
    renderBlock();
    fireEvent.click(await screen.findByRole('button', { name: 'Закрыть доступ' }));
    const dialog = await screen.findByRole('dialog');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Закрыть доступ' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Не удалось закрыть доступ',
    );
    expect(screen.queryByText('Доступ по ссылке закрыт')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Ссылка без входа')).toBeInTheDocument();
  });

  it('сбой чтения состояния — баннер с повтором, а не пустой блок', async () => {
    const server = serveShareLink({ token: null, views: 0 });
    server.faults.get = new Error('сеть');
    renderBlock();

    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось узнать');
    server.faults.get = undefined;
    fireEvent.click(screen.getByRole('button', { name: 'Попробовать ещё раз' }));

    expect(
      await screen.findByRole('button', { name: 'Открыть доступ по ссылке' }),
    ).toBeInTheDocument();
  });

  it('сбой открытия: текст сбоя, ссылка закрыта, объявления «открыт» и фокуса на поле нет', async () => {
    const server = serveShareLink({ token: null, views: 0 });
    server.faults.post = new Error('сеть');
    renderBlock();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Открыть доступ по ссылке' }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Не удалось открыть доступ',
    );
    expect(screen.queryByText('Доступ по ссылке открыт')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Ссылка без входа')).not.toBeInTheDocument();
  });

  it('буфер недоступен: показан текст сбоя копирования', async () => {
    serveShareLink({ token: TOKEN, views: 0 });
    writeText.mockRejectedValue(new Error('нет доступа'));
    Object.defineProperty(document, 'execCommand', {
      value: vi.fn(() => false),
      configurable: true,
    });
    renderBlock();

    fireEvent.click(await screen.findByRole('button', { name: 'Скопировать' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось скопировать');
  });
});
