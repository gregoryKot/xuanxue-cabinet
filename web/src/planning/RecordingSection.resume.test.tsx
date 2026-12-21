// Незаконченная загрузка записи (ADR-0209): карточка «остановилась на N %», продолжение тем же
// файлом, другой файл, «Убрать загрузку» и загрузка, которую ведёт другая вкладка.
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LessonDto, PendingRecordingUploadDto } from '@xuanxue/shared';
import { ApiError } from '../api/http';
import type * as HttpModule from '../api/http';
import { mockedApiFetch, resetApiFetchBetweenTests } from '../test-support/apiFetchMock';
import { mockApiByRoute } from '../test-support/mockApiByRoute';
import { RecordingSection } from './RecordingSection';

vi.mock('../api/http', async () => {
  const actual = await vi.importActual<typeof HttpModule>('../api/http');
  return { ...actual, apiFetch: vi.fn() };
});

resetApiFetchBetweenTests();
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

    serverRoutes([PENDING], {
      'DELETE /recording-uploads/u1': new ApiError('Нет.', 404, 'not_found'),
    });
    await user.click(screen.getByRole('button', { name: 'Убрать загрузку' }));
    await waitFor(() =>
      expect(
        screen.queryByText('Не удалось убрать загрузку. Попробуйте ещё раз.'),
      ).not.toBeInTheDocument(),
    );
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
      await screen.findByText('Эта запись загружается в другой вкладке.'),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Выбрать файл')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Убрать загрузку' }),
    ).not.toBeInTheDocument();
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
      screen.queryByText('Эта запись загружается в другой вкладке.'),
    ).not.toBeInTheDocument();
  });

  it('незаконченных нет — обычная зона без карточки', async () => {
    serverRoutes([]);
    renderSection();

    expect(await screen.findByLabelText('Выбрать файл записи')).toBeInTheDocument();
    expect(screen.queryByText(/Загрузка записи остановилась на/)).not.toBeInTheDocument();
  });
});
