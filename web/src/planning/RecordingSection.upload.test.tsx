// Запись занятия файлом (ADR-0207): файл выбран — загрузка стартует сразу, без кнопки
// «Загрузить»; запись встаёт в занятие сама, список берётся из ответа. Сеть — через
// `mockApiByRoute` (метод и путь; очередей `…Once` нет, check-once-mock-ratchet.mjs).
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LessonDto } from '@xuanxue/shared';
import { ApiError } from '../api/http';
import type * as HttpModule from '../api/http';
import { mockedApiFetch, resetApiFetchBetweenTests } from '../test-support/apiFetchMock';
import { mockApiByRoute } from '../test-support/mockApiByRoute';
import { getBannerVideoUploads } from '../video-upload/videoUploadBannerSource';
import { getVideoUploadState } from '../video-upload/videoUploadStore';
import { RecordingSection } from './RecordingSection';
import { clearUploadSession } from './recordingUploadSession';

vi.mock('../api/http', async () => {
  const actual = await vi.importActual<typeof HttpModule>('../api/http');
  return { ...actual, apiFetch: vi.fn() };
});

resetApiFetchBetweenTests();
// Название и ссылка живут вне экрана (recordingUploadSession.ts): между тестами их стираем.
beforeEach(() => clearUploadSession('lesson-recording:l1'));

// Часы фиксируем: «ученики уже видят» зависит от того, началось ли занятие. Подменяется
// только Date: таймеры настоящие, userEvent и ожидания работают как обычно.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-01T12:00:00.000Z'));
});
afterEach(() => {
  vi.useRealTimers();
});

const EIGHT_MIB = 8 * 1024 * 1024;
const NEW_RECORDING = { id: 'r1', title: '', videoId: 'u1' };

function lessonAt(startsAt: string): LessonDto {
  return { id: 'l1', startsAt, recordings: [NEW_RECORDING] } as LessonDto;
}
const PAST_LESSON = lessonAt('2026-11-01T16:00:00.000Z');
const FUTURE_LESSON = lessonAt('2026-12-20T16:00:00.000Z');

function session(receivedParts: number[]) {
  return { id: 'u1', partBytes: EIGHT_MIB, partCount: 1, receivedParts };
}

/** Весь путь сервера: старт, часть, complete. Что-то можно подменить. */
function serverRoutes(overrides: Record<string, unknown> = {}) {
  mockApiByRoute({
    'GET /recording-uploads': [],
    'POST /recording-uploads': session([]),
    'PUT /lesson-videos/u1/parts/1': session([1]),
    'POST /recording-uploads/u1/complete': PAST_LESSON,
    'DELETE /recording-uploads/u1': undefined,
    ...overrides,
  });
}

function makeFile(): File {
  return new File([new Uint8Array(20)], 'zanyatie.mp4', { type: 'video/mp4' });
}

function renderSection() {
  const onRecordings = vi.fn();
  const props = {
    lessonId: 'l1',
    recordings: [],
    onRecordings,
    uploadLabel: 'Тайцзи',
  };
  const view = render(<RecordingSection {...props} />);
  return { onRecordings, user: userEvent.setup(), view, props };
}

async function pickFile(user: ReturnType<typeof userEvent.setup>) {
  await user.upload(screen.getByLabelText('Выбрать файл записи'), makeFile());
}

function bodyOf(path: string, method: string) {
  return mockedApiFetch.mock.calls.find(
    ([callPath, init]) => callPath === path && init?.method === method,
  )?.[1]?.body;
}

describe('RecordingSection — файл записи: путь без кнопки «Загрузить»', () => {
  it('файл выбран — старт, часть и complete идут сами, запись встаёт в занятие', async () => {
    serverRoutes();
    const { onRecordings, user } = renderSection();

    await pickFile(user);

    await waitFor(() => expect(onRecordings).toHaveBeenCalledWith([NEW_RECORDING]));
    expect(bodyOf('/recording-uploads', 'POST')).toMatchObject({
      lessonId: 'l1',
      sizeBytes: 20,
    });
    expect(
      screen.queryByRole('button', { name: /Загрузить|Добавить запись$/ }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/Ученики уже видят её в/)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/Запись загружена/);
    expect(screen.getByLabelText('Выбрать файл записи')).toBeInTheDocument();
  });

  it('занятие впереди — не обещаем, что ученики уже видят запись', async () => {
    serverRoutes({ 'POST /recording-uploads/u1/complete': FUTURE_LESSON });
    const { user } = renderSection();

    await pickFile(user);

    expect(
      await screen.findByText(/Ученики увидят её в .*когда занятие начнётся/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/уже видят/)).not.toBeInTheDocument();
  });

  it('название и ссылка, вписанные до файла, уходят на старт и после успеха очищаются', async () => {
    serverRoutes();
    const { onRecordings, user } = renderSection();

    await user.type(screen.getByLabelText('Название записи'), 'Занятие целиком');
    await user.type(screen.getByLabelText('Ссылка на запись'), 'https://youtu.be/2');
    await pickFile(user);

    await waitFor(() => expect(onRecordings).toHaveBeenCalled());
    expect(bodyOf('/recording-uploads', 'POST')).toMatchObject({
      title: 'Занятие целиком',
      url: 'https://youtu.be/2',
    });
    expect(screen.getByLabelText('Название записи')).toHaveValue('');
    expect(screen.getByLabelText('Ссылка на запись')).toHaveValue('');
  });

  it('название поменяли во время загрузки — перед complete сервер получает новое', async () => {
    let finishPart!: () => void;
    const part = new Promise((resolve) => {
      finishPart = () => resolve(session([1]));
    });
    serverRoutes({ 'PUT /lesson-videos/u1/parts/1': part });
    const { onRecordings, user } = renderSection();

    await user.type(screen.getByLabelText('Название записи'), 'А');
    await pickFile(user);
    await screen.findByRole('progressbar');
    await user.clear(screen.getByLabelText('Название записи'));
    await user.type(screen.getByLabelText('Название записи'), 'Б');
    act(() => finishPart());

    await waitFor(() => expect(onRecordings).toHaveBeenCalled());
    const starts = mockedApiFetch.mock.calls.filter(
      ([path, init]) => path === '/recording-uploads' && init?.method === 'POST',
    );
    expect(starts.map(([, init]) => (init?.body as { title: string }).title)).toEqual([
      'А',
      'Б',
    ]);
  });

  it('ссылка не https — файл всё равно стартует без ссылки, ошибка на открытом поле', async () => {
    serverRoutes({ 'PUT /lesson-videos/u1/parts/1': new Promise(() => {}) });
    const { user } = renderSection();

    await user.type(screen.getByLabelText('Ссылка на запись'), 'youtu.be/2');
    await pickFile(user);

    await waitFor(() =>
      expect(bodyOf('/recording-uploads', 'POST')).toMatchObject({
        url: undefined,
        holdPost: true,
      }),
    );
    expect(screen.getAllByText('Ссылка должна начинаться с https://.')).not.toHaveLength(
      0,
    );
    expect(
      screen
        .getByText('Название и ссылка для каналов — необязательно')
        .closest('details'),
    ).toHaveAttribute('open');
  });

  it('ссылка с ошибкой: после загрузки сказано, что поста нет, и ссылка осталась в поле', async () => {
    serverRoutes();
    const { user } = renderSection();

    await user.type(screen.getByLabelText('Ссылка на запись'), 'youtu.be/2');
    await pickFile(user);

    expect(await screen.findByText(/В каналы ничего не ушло/)).toBeInTheDocument();
    expect(screen.getByLabelText('Ссылка на запись')).toHaveValue('youtu.be/2');
    expect(screen.getAllByText('Ссылка должна начинаться с https://.')).not.toHaveLength(
      0,
    );
  });

  it('про пост и ссылку без входа сказано в самой зоне загрузки, до файла', () => {
    serverRoutes();
    renderSection();

    const zoneHint = screen.getByText(/уйдёт постом в каналы группы/);

    expect(zoneHint.closest('details')).toBeNull();
    expect(zoneHint).toHaveTextContent(/без входа/);
  });

  it('блок раскрыт вручную — набор ссылки не схлопывает его и не кричит на первой букве', async () => {
    serverRoutes();
    const { user } = renderSection();
    const summary = screen.getByText('Название и ссылка для каналов — необязательно');
    await user.click(summary);
    const details = summary.closest('details');
    expect(details).toHaveAttribute('open');

    await user.type(screen.getByLabelText('Ссылка на запись'), 'h');
    expect(screen.queryByText('Ссылка должна начинаться с https://.')).toBeNull();
    await user.type(screen.getByLabelText('Ссылка на запись'), 'ttps://youtu.be/1');

    expect(details).toHaveAttribute('open');
    expect(screen.getByLabelText('Ссылка на запись')).toHaveValue('https://youtu.be/1');
  });

  it('вернулся на экран и вписал название во время загрузки — до сервера доходит оно', async () => {
    let finishPart!: () => void;
    const part = new Promise((resolve) => {
      finishPart = () => resolve(session([1]));
    });
    serverRoutes({ 'PUT /lesson-videos/u1/parts/1': part });
    const { user, view, props } = renderSection();
    await pickFile(user);
    await screen.findByRole('progressbar');
    view.unmount();

    const second = vi.fn();
    render(<RecordingSection {...props} onRecordings={second} />);
    await user.type(await screen.findByLabelText('Название записи'), 'Б');
    act(() => finishPart());

    await waitFor(() => expect(second).toHaveBeenCalled());
    const titles = mockedApiFetch.mock.calls
      .filter(([path, init]) => path === '/recording-uploads' && init?.method === 'POST')
      .map(([, init]) => (init?.body as { title?: string }).title);
    expect(titles).toEqual([undefined, 'Б']);
    expect(screen.getByLabelText('Название записи')).toHaveValue('');
  });

  it('скринридеру объявляется «Файл выбран, загрузка началась»', async () => {
    serverRoutes({ 'PUT /lesson-videos/u1/parts/1': new Promise(() => {}) });
    const { user } = renderSection();

    await pickFile(user);

    const live = screen.getAllByText('Файл выбран, загрузка началась');
    expect(live[0]?.closest('[aria-live="polite"]')).not.toBeNull();
  });
});

describe('RecordingSection — пока файл грузится', () => {
  it('полоса, «Можно пользоваться кабинетом…», «Отменить»; зоны выбора нет', async () => {
    serverRoutes({ 'PUT /lesson-videos/u1/parts/1': new Promise(() => {}) });
    const { user } = renderSection();

    await pickFile(user);

    expect(await screen.findByRole('progressbar')).toBeInTheDocument();
    expect(screen.getByText('zanyatie.mp4')).toBeInTheDocument();
    expect(screen.getByText('Не закрывайте вкладку').tagName).toBe('STRONG');
    expect(screen.getByText(/Можно пользоваться кабинетом/)).toBeInTheDocument();
    expect(screen.queryByText(/Не закрывайте страницу/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Выбрать файл записи')).not.toBeInTheDocument();
  });

  it('«Отменить» снимает загрузку на сервере и возвращает зону выбора', async () => {
    serverRoutes({ 'PUT /lesson-videos/u1/parts/1': new Promise(() => {}) });
    const { user } = renderSection();
    await pickFile(user);
    await screen.findByRole('progressbar');

    await user.click(screen.getByRole('button', { name: 'Отменить' }));

    expect(await screen.findByLabelText('Выбрать файл записи')).toBeInTheDocument();
    await waitFor(() =>
      expect(
        mockedApiFetch.mock.calls.some(
          ([path, init]) => path === '/recording-uploads/u1' && init?.method === 'DELETE',
        ),
      ).toBe(true),
    );
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('«Отменить» до ответа старта: на сервере снимать пока нечего, зона возвращается', async () => {
    serverRoutes({ 'POST /recording-uploads': new Promise(() => {}) });
    const { user } = renderSection();
    await pickFile(user);
    await screen.findByRole('progressbar');

    await user.click(screen.getByRole('button', { name: 'Отменить' }));

    expect(await screen.findByLabelText('Выбрать файл записи')).toBeInTheDocument();
    expect(mockedApiFetch.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(
      false,
    );
  });

  it('сбой отмены на сервере экран не ломает: зона на месте', async () => {
    serverRoutes({
      'PUT /lesson-videos/u1/parts/1': new Promise(() => {}),
      'DELETE /recording-uploads/u1': new ApiError('Не вышло.', 500, 'internal_error'),
    });
    const { user } = renderSection();
    await pickFile(user);
    await screen.findByRole('progressbar');

    await user.click(screen.getByRole('button', { name: 'Отменить' }));

    expect(await screen.findByLabelText('Выбрать файл записи')).toBeInTheDocument();
  });

  it('отказ сервера на старте — его текст, зона выбора возвращается', async () => {
    serverRoutes({
      'POST /recording-uploads': new ApiError(
        'Этот формат не подойдёт. Нужен mp4.',
        400,
        'invalid_input',
      ),
    });
    const { user } = renderSection();

    await pickFile(user);

    expect(await screen.findByText('Этот формат не подойдёт. Нужен mp4.')).toBeVisible();
    expect(screen.getByLabelText('Выбрать файл записи')).toBeInTheDocument();
  });

  it('старый сервер на выкате (Cannot POST) — «Не получилось начать загрузку», не «занятие не найдено»', async () => {
    serverRoutes({
      'POST /recording-uploads': new ApiError(
        'Cannot POST /api/recording-uploads',
        404,
        'not_found',
      ),
    });
    const { user } = renderSection();

    await pickFile(user);

    expect(
      await screen.findByText('Не получилось начать загрузку. Попробуйте ещё раз.'),
    ).toBeVisible();
    expect(screen.queryByText(/не найден/i)).not.toBeInTheDocument();
  });

  it('плашке на других экранах загрузка передаёт подпись занятия и адрес страницы', async () => {
    serverRoutes({ 'POST /recording-uploads/u1/complete': new Promise(() => {}) });
    const { user } = renderSection();

    await pickFile(user);

    await waitFor(() =>
      expect(getBannerVideoUploads()).toMatchObject([
        { key: 'lesson-recording:l1', label: 'Тайцзи', returnTo: '/planning/l1' },
      ]),
    );
  });
});

describe('RecordingSection — сбой привязки после всех частей', () => {
  const NOT_BOUND = /Файл загружен, но в занятие не встал\. Нажмите «Повторить»/;

  it('«Повторить» зовёт complete ещё раз, части заново не уходят', async () => {
    serverRoutes({
      'POST /recording-uploads/u1/complete': new ApiError(
        'Занятие не найдено.',
        404,
        'not_found',
      ),
    });
    const { onRecordings, user } = renderSection();
    await pickFile(user);
    expect(await screen.findByText(NOT_BOUND)).toBeInTheDocument();

    serverRoutes();
    await user.click(screen.getByRole('button', { name: 'Повторить' }));

    await waitFor(() => expect(onRecordings).toHaveBeenCalledWith([NEW_RECORDING]));
    expect(screen.queryByText(NOT_BOUND)).not.toBeInTheDocument();
  });

  it('сбой привязки — зоны выбора нет, «Повторить» главная, есть «Убрать загрузку»', async () => {
    serverRoutes({
      'POST /recording-uploads/u1/complete': new ApiError('Нет.', 404, 'not_found'),
    });
    const { user } = renderSection();
    await pickFile(user);
    await screen.findByText(NOT_BOUND);

    expect(screen.queryByLabelText('Выбрать файл записи')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Убрать загрузку' }));

    expect(await screen.findByLabelText('Выбрать файл записи')).toBeInTheDocument();
    await waitFor(() =>
      expect(
        mockedApiFetch.mock.calls.some(
          ([path, init]) => path === '/recording-uploads/u1' && init?.method === 'DELETE',
        ),
      ).toBe(true),
    );
  });

  it('«ссылка занята» и возврат на экран — тот же текст сервера, без «Выбрать файл»', async () => {
    const taken = 'В занятии уже есть запись с этой ссылкой. Файл встанет без ссылки.';
    serverRoutes({
      'POST /recording-uploads/u1/complete': new ApiError(taken, 409, 'conflict'),
    });
    const { user, view, props } = renderSection();
    await pickFile(user);
    await screen.findByText(taken);
    view.unmount();

    render(<RecordingSection {...props} />);

    expect(await screen.findByText(taken)).toBeInTheDocument();
    expect(screen.queryByLabelText('Выбрать файл')).not.toBeInTheDocument();
    expect(screen.queryByText(/Выберите тот же файл/)).not.toBeInTheDocument();
  });

  it('«ссылка занята» (409) — текст сервера, без «Повторить»', async () => {
    const taken = 'В занятии уже есть запись с этой ссылкой. Файл встанет без ссылки.';
    serverRoutes({
      'POST /recording-uploads/u1/complete': new ApiError(taken, 409, 'conflict'),
    });
    const { user } = renderSection();

    await pickFile(user);

    expect(await screen.findByText(taken)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Повторить' })).not.toBeInTheDocument();
  });

  it('вернулся на экран после сбоя — просим выбрать тот же файл', async () => {
    serverRoutes({
      'POST /recording-uploads/u1/complete': new ApiError(
        'Занятие не найдено.',
        404,
        'not_found',
      ),
    });
    const { user, view, props } = renderSection();
    await pickFile(user);
    await screen.findByText(NOT_BOUND);
    view.unmount();

    render(<RecordingSection {...props} />);

    expect(await screen.findByText(/Выберите тот же файл —/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Повторить' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Выбрать файл')).toBeInTheDocument();
  });
});

describe('RecordingSection — вернулся на экран', () => {
  it('загрузка кончилась без экрана — итог ждёт: список, сообщение и «готово» на месте', async () => {
    let finish!: () => void;
    const complete = new Promise((resolve) => {
      finish = () => resolve(PAST_LESSON);
    });
    serverRoutes({ 'POST /recording-uploads/u1/complete': complete });
    const { onRecordings, user, view, props } = renderSection();
    await pickFile(user);
    await screen.findByRole('progressbar');
    view.unmount();

    act(() => finish());
    await waitFor(() =>
      expect(getVideoUploadState('lesson-recording:l1').phase).toBe('done'),
    );
    expect(onRecordings).not.toHaveBeenCalled();
    const second = vi.fn();
    render(<RecordingSection {...props} onRecordings={second} />);

    await waitFor(() => expect(second).toHaveBeenCalledWith([NEW_RECORDING]));
    expect(screen.getByText(/Ученики уже видят её в/)).toBeInTheDocument();
  });
});
