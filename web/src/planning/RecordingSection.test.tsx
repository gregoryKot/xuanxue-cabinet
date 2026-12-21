// RecordingSection напрямую — вынесено из теста страницы занятия (ревью
// п.17: тот рос за 300 строк, «запись» — самостоятельная
// секция, не завязанная на диалог занятия).
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/http';
import type * as HttpModule from '../api/http';
import { mockedApiFetch, resetApiFetchBetweenTests } from '../test-support/apiFetchMock';
import { mockApiByRoute } from '../test-support/mockApiByRoute';
import { RecordingSection } from './RecordingSection';
import { clearUploadSession } from './recordingUploadSession';

vi.mock('../api/http', async () => {
  const actual = await vi.importActual<typeof HttpModule>('../api/http');
  return { ...actual, apiFetch: vi.fn() };
});

resetApiFetchBetweenTests();
// Название и ссылка живут вне экрана (recordingUploadSession.ts): между тестами их стираем.
beforeEach(() => clearUploadSession('lesson-recording:l1'));

const LINK_RECORDING = { id: 'r2', title: '', url: 'https://youtu.be/2' };

function renderSection(
  recordings: Parameters<typeof RecordingSection>[0]['recordings'] = [],
  addByLink: unknown = { recordings: [LINK_RECORDING] },
) {
  mockApiByRoute({
    'GET /recording-uploads': [],
    'POST /lessons/l1/recording': addByLink,
  });
  const onRecordings = vi.fn();
  render(
    <RecordingSection
      lessonId="l1"
      recordings={recordings}
      onRecordings={onRecordings}
      uploadLabel="Тайцзи"
    />,
  );
  return { onRecordings };
}

function recordingBody() {
  return mockedApiFetch.mock.calls.find(([path]) => path === '/lessons/l1/recording')?.[1]
    ?.body;
}

describe('RecordingSection — список записей', () => {
  it('запись со ссылкой — ссылка кликабельна', () => {
    renderSection([{ id: 'r1', title: 'Часть 1', url: 'https://youtu.be/1' }]);
    expect(screen.getByRole('link', { name: 'Часть 1' })).toHaveAttribute(
      'href',
      'https://youtu.be/1',
    );
  });

  // ADR-0100: та же механика, что в архиве ученика — один компонент.
  it('запись на YouTube — кнопка плеера рядом со ссылкой', () => {
    renderSection([{ id: 'r1', title: 'Часть 1', url: 'https://youtu.be/dQw4w9WgXcQ' }]);

    expect(screen.getByRole('button', { name: 'Смотреть здесь' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Часть 1' })).toBeInTheDocument();
  });

  it('запись без ссылки (видео из Telegram) — название без ссылки', () => {
    renderSection([{ id: 'r1', title: 'Видео в чате' }]);
    expect(screen.getByText('Видео в чате')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Видео в чате' })).not.toBeInTheDocument();
  });

  it('запись без названия — подпись «Запись» по умолчанию', () => {
    renderSection([{ id: 'r1', title: '', url: 'https://youtu.be/1' }]);
    expect(screen.getByRole('link', { name: 'Запись' })).toBeInTheDocument();
  });
});

describe('RecordingSection — запись одной ссылкой', () => {
  it('кнопки «по ссылке» нет, пока ссылка не вписана', () => {
    renderSection();

    expect(
      screen.queryByRole('button', { name: 'Добавить только ссылку, без файла' }),
    ).not.toBeInTheDocument();
  });

  it('ссылка и название уходят одним запросом, список берётся из ответа, поля пустеют', async () => {
    const user = userEvent.setup();
    const { onRecordings } = renderSection();

    await user.type(screen.getByLabelText('Название записи'), 'Часть 2');
    await user.type(screen.getByLabelText('Ссылка на запись'), 'https://youtu.be/2');
    await user.click(
      screen.getByRole('button', { name: 'Добавить только ссылку, без файла' }),
    );

    await waitFor(() => expect(onRecordings).toHaveBeenCalledWith([LINK_RECORDING]));
    expect(recordingBody()).toEqual({ title: 'Часть 2', url: 'https://youtu.be/2' });
    expect(screen.getByLabelText('Ссылка на запись')).toHaveValue('');
    expect(screen.getByLabelText('Название записи')).toHaveValue('');
  });

  it('ссылка не https — ошибка на поле, запроса на добавление нет', async () => {
    const user = userEvent.setup();
    renderSection();

    await user.type(screen.getByLabelText('Ссылка на запись'), 'youtu.be/2');
    await user.click(
      screen.getByRole('button', { name: 'Добавить только ссылку, без файла' }),
    );

    expect(
      await screen.findAllByText('Ссылка должна начинаться с https://.'),
    ).not.toHaveLength(0);
    expect(recordingBody()).toBeUndefined();
  });

  it('сбой на сервере — его текст под полем', async () => {
    const user = userEvent.setup();
    renderSection([], new ApiError('Ссылка уже добавлена.', 409, 'conflict'));

    await user.type(screen.getByLabelText('Ссылка на запись'), 'https://youtu.be/2');
    await user.click(
      screen.getByRole('button', { name: 'Добавить только ссылку, без файла' }),
    );

    expect(await screen.findByText('Ссылка уже добавлена.')).toBeInTheDocument();
  });

  it('не-ApiError сбой — общий текст', async () => {
    const user = userEvent.setup();
    renderSection([], new Error('boom'));

    await user.type(screen.getByLabelText('Ссылка на запись'), 'https://youtu.be/2');
    await user.click(
      screen.getByRole('button', { name: 'Добавить только ссылку, без файла' }),
    );

    expect(
      await screen.findByText('Не удалось добавить запись. Попробуйте ещё раз.'),
    ).toBeInTheDocument();
  });
});
