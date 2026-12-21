// Незаконченная загрузка записи (ADR-0209): карточка «остановилась на N %», продолжение тем же
// файлом, другой файл, «Убрать загрузку» и загрузка, которую ведёт другая вкладка.
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LessonDto, PendingRecordingUploadDto } from '@xuanxue/shared';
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
afterEach(() => {
  vi.unstubAllGlobals();
});

const PENDING: PendingRecordingUploadDto = {
  id: 'u1',
  partBytes: 8,
  partCount: 3,
  receivedParts: [1],
  lessonId: 'l1',
  sizeBytes: 20,
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
};
const LESSON = {
  id: 'l1',
  startsAt: '2020-01-01T10:00:00Z',
  recordings: [{ id: 'r1', title: '', videoId: 'u1' }],
} as LessonDto;
const RESUMED = { id: 'u1', partBytes: 8, partCount: 3, receivedParts: [1, 2, 3] };

function serverRoutes(pending: PendingRecordingUploadDto[], overrides = {}) {
  let list = pending;
  mockApiByRoute({
    'GET /recording-uploads': () => list,
    'DELETE /recording-uploads/u1': () => {
      list = [];
    },
    'POST /recording-uploads': RESUMED,
    'PUT /lesson-videos/u1/parts/1': RESUMED,
    'PUT /lesson-videos/u1/parts/2': RESUMED,
    'PUT /lesson-videos/u1/parts/3': RESUMED,
    'POST /recording-uploads/u1/complete': LESSON,
    ...overrides,
  });
}

function renderSection() {
  const onRecordings = vi.fn();
  render(
    <RecordingSection
      lessonId="l1"
      recordings={[]}
      onRecordings={onRecordings}
      uploadLabel="Тайцзи"
    />,
  );
  return { onRecordings, user: userEvent.setup() };
}

const fileOf = (size: number) =>
  new File([new Uint8Array(size)], 'zanyatie.mp4', { type: 'video/mp4' });

const callsOf = (method: string) =>
  mockedApiFetch.mock.calls.filter(([, init]) => init?.method === method);

describe('RecordingSection — загрузка остановилась', () => {
  it('карточка вместо зоны: процент из принятых частей и два действия', async () => {
    serverRoutes([PENDING]);
    renderSection();

    expect(
      await screen.findByText(/Загрузка записи остановилась на/),
    ).toBeInTheDocument();
    expect(screen.getByText('40 %').tagName).toBe('STRONG');
    expect(
      screen.getByText(/Выберите тот же файл — продолжим с этого места/),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Выбрать файл')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Убрать загрузку' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Выбрать файл записи')).not.toBeInTheDocument();
  });

  it('тот же файл — загрузка продолжается и доходит до занятия; карточка уходит', async () => {
    serverRoutes([PENDING]);
    const { onRecordings, user } = renderSection();
    await screen.findByText(/Загрузка записи остановилась на/);

    serverRoutes([], { 'POST /recording-uploads/u1/complete': LESSON });
    await user.upload(screen.getByLabelText('Выбрать файл'), fileOf(20));

    await waitFor(() => expect(onRecordings).toHaveBeenCalledWith(LESSON.recordings));
    expect(screen.queryByText(/Загрузка записи остановилась на/)).not.toBeInTheDocument();
    expect(await screen.findByLabelText('Выбрать файл записи')).toBeInTheDocument();
  });

  it('другой размер — «Это другой файл», «Выбрать другой» возвращает карточку', async () => {
    serverRoutes([PENDING]);
    const { user } = renderSection();
    await screen.findByText(/Загрузка записи остановилась на/);

    await user.upload(screen.getByLabelText('Выбрать файл'), fileOf(21));

    expect(
      screen.getByText('Это другой файл. Начать его загрузку заново?'),
    ).toBeInTheDocument();
    expect(callsOf('POST')).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Выбрать другой' }));
    expect(screen.getByLabelText('Выбрать файл')).toBeInTheDocument();
  });

  it('«Начать заново» убирает старую загрузку и начинает новую', async () => {
    serverRoutes([PENDING]);
    const { onRecordings, user } = renderSection();
    await screen.findByText(/Загрузка записи остановилась на/);
    await user.upload(screen.getByLabelText('Выбрать файл'), fileOf(21));

    await user.click(screen.getByRole('button', { name: 'Начать заново' }));

    await waitFor(() => expect(onRecordings).toHaveBeenCalled());
    const verbs = mockedApiFetch.mock.calls
      .map(([path, init]) => `${init?.method ?? 'GET'} ${path.split('?')[0]}`)
      .filter((call) => /^(DELETE|POST \/recording-uploads$)/.test(call));
    expect(verbs.slice(0, 2)).toEqual([
      'DELETE /recording-uploads/u1',
      'POST /recording-uploads',
    ]);
  });

  it('«Убрать загрузку» — DELETE, и экран возвращается к зоне выбора', async () => {
    serverRoutes([PENDING]);
    const { user } = renderSection();
    await screen.findByText(/Загрузка записи остановилась на/);

    await user.click(screen.getByRole('button', { name: 'Убрать загрузку' }));

    expect(await screen.findByLabelText('Выбрать файл записи')).toBeInTheDocument();
    expect(callsOf('DELETE')).toHaveLength(1);
    expect(screen.queryByText(/Загрузка записи остановилась на/)).not.toBeInTheDocument();
  });

  it('после «Убрать загрузку» список не перечитывается (ADR-0087)', async () => {
    // Сервер «забыл» удалить: если бы список перечитывался, карточка вернулась бы.
    serverRoutes([PENDING], { 'DELETE /recording-uploads/u1': undefined });
    const { user } = renderSection();
    await screen.findByText(/Загрузка записи остановилась на/);
    const isListGet = ([path, init]: (typeof mockedApiFetch.mock.calls)[number]) =>
      path.startsWith('/recording-uploads?') && !init?.method;
    const getsBefore = mockedApiFetch.mock.calls.filter(isListGet).length;

    await user.click(screen.getByRole('button', { name: 'Убрать загрузку' }));

    expect(await screen.findByLabelText('Выбрать файл записи')).toBeInTheDocument();
    expect(mockedApiFetch.mock.calls.filter(isListGet)).toHaveLength(getsBefore);
  });

  it('сбой «Убрать загрузку» — понятный текст; 404 (уже убрана) — без шума', async () => {
    serverRoutes([PENDING], {
      'DELETE /recording-uploads/u1': new ApiError('Сбой.', 500, 'internal_error'),
    });
    const { user } = renderSection();
    await screen.findByText(/Загрузка записи остановилась на/);

    await user.click(screen.getByRole('button', { name: 'Убрать загрузку' }));
    expect(
      await screen.findByText('Не удалось убрать загрузку. Попробуйте ещё раз.'),
    ).toBeInTheDocument();
    expect(screen.getByText(/Загрузка записи остановилась на/)).toBeInTheDocument();

    serverRoutes([PENDING], {
      'DELETE /recording-uploads/u1': new ApiError('Нет.', 404, 'not_found'),
    });
    await user.click(screen.getByRole('button', { name: 'Убрать загрузку' }));
    await waitFor(() =>
      expect(
        screen.queryByText('Не удалось убрать загрузку. Попробуйте ещё раз.'),
      ).not.toBeInTheDocument(),
    );
    expect(await screen.findByLabelText('Выбрать файл записи')).toBeInTheDocument();
  });

  it('загрузку ведёт другая вкладка — только текст, без кнопок, которые её сломают', async () => {
    vi.stubGlobal('navigator', {
      locks: {
        query: vi.fn().mockResolvedValue({ held: [{ name: 'recording-upload:u1' }] }),
      },
    });
    serverRoutes([PENDING]);
    renderSection();

    expect(
      await screen.findByText(/Эта запись загружается в другой вкладке/),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Выбрать файл')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Убрать загрузку' }),
    ).not.toBeInTheDocument();
  });

  it('файл бросили на карточку — продолжается, как после выбора', async () => {
    serverRoutes([PENDING]);
    const { onRecordings } = renderSection();
    const text = await screen.findByText(/Загрузка записи остановилась на/);
    serverRoutes([], { 'POST /recording-uploads/u1/complete': LESSON });

    fireEvent.drop(text.parentElement as HTMLElement, {
      dataTransfer: { types: ['Files'], files: [fileOf(20)] },
    });

    await waitFor(() => expect(onRecordings).toHaveBeenCalledWith(LESSON.recordings));
  });

  it('на карточку бросили два файла — понятный отказ, загрузка не начинается', async () => {
    serverRoutes([PENDING]);
    renderSection();
    const text = await screen.findByText(/Загрузка записи остановилась на/);

    fireEvent.drop(text.parentElement as HTMLElement, {
      dataTransfer: { types: ['Files'], files: [fileOf(20), fileOf(20)] },
    });

    expect(await screen.findByRole('alert')).toHaveTextContent('Бросьте один файл');
    expect(callsOf('PUT')).toHaveLength(0);
  });

  it('другая вкладка закончила — вернулись на эту, карточка снова с кнопками, список перечитан', async () => {
    let isHeld = true;
    vi.stubGlobal('navigator', {
      locks: {
        query: vi.fn(() =>
          Promise.resolve({ held: isHeld ? [{ name: 'recording-upload:u1' }] : [] }),
        ),
      },
    });
    serverRoutes([PENDING]);
    renderSection();
    await screen.findByText(/Эта запись загружается в другой вкладке/);
    const listCalls = () =>
      mockedApiFetch.mock.calls.filter(([path]) => path.startsWith('/recording-uploads?'))
        .length;
    const before = listCalls();

    isHeld = false;
    fireEvent(document, new Event('visibilitychange'));

    expect(await screen.findByLabelText('Выбрать файл')).toBeInTheDocument();
    await waitFor(() => expect(listCalls()).toBeGreaterThan(before));
  });

  it('пока замок не проверен, карточки и зоны нет — макет не прыгает', async () => {
    vi.stubGlobal('navigator', {
      locks: { query: vi.fn(() => new Promise(() => {})) },
    });
    serverRoutes([PENDING]);
    renderSection();

    await waitFor(() => expect(mockedApiFetch).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(screen.queryByText(/Загрузка записи остановилась на/)).toBeNull();
    expect(screen.queryByLabelText('Выбрать файл записи')).toBeNull();
  });

  it('экран закрыли, пока браузер отвечал про замки, — позднее «другая вкладка» уже никому не нужно', async () => {
    let answer!: (value: object) => void;
    vi.stubGlobal('navigator', {
      locks: {
        query: vi.fn(() => new Promise((resolve) => (answer = resolve))),
      },
    });
    serverRoutes([PENDING]);
    const view = render(
      <RecordingSection
        lessonId="l1"
        recordings={[]}
        onRecordings={vi.fn()}
        uploadLabel="Тайцзи"
      />,
    );
    await waitFor(() => expect(answer).toBeDefined());

    view.unmount();
    answer({ held: [{ name: 'recording-upload:u1' }] });

    expect(
      screen.queryByText(/Эта запись загружается в другой вкладке/),
    ).not.toBeInTheDocument();
  });

  it('незаконченных нет — обычная зона без карточки', async () => {
    serverRoutes([]);
    renderSection();

    expect(await screen.findByLabelText('Выбрать файл записи')).toBeInTheDocument();
    expect(screen.queryByText(/Загрузка записи остановилась на/)).not.toBeInTheDocument();
  });
});
