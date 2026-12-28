// Находка ревью ADR-0212: вкладка перезагрузилась посреди загрузки, поля опустели, и
// повторный старт стирал на сервере ссылку учителя и придержанный пост. Новая вкладка —
// пустая сессия (recordingUploadSession.ts) и незаконченная загрузка с сервера.
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PendingRecordingUploadDto } from '@xuanxue/shared';
import type * as HttpModule from '../api/http';
import { mockedApiFetch, resetApiFetchBetweenTests } from '../test-support/apiFetchMock';
import { mockApiByRoute } from '../test-support/mockApiByRoute';
import { RecordingSection } from './RecordingSection';
import {
  clearUploadSession,
  patchUploadSession,
  readUploadSession,
  restoreUploadSession,
} from './recordingUploadSession';

vi.mock('../api/http', async () => {
  const actual = await vi.importActual<typeof HttpModule>('../api/http');
  return { ...actual, apiFetch: vi.fn() };
});

const STORE_KEY = 'lesson-recording:l1';
resetApiFetchBetweenTests();
beforeEach(() => clearUploadSession(STORE_KEY));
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
const URL_FROM_SERVER = 'https://youtu.be/abc';
const HELD_TEXT = /В прошлый раз ссылка не разобралась/;
const LESSON = { id: 'l1', startsAt: '2020-01-01T10:00:00Z', recordings: [] };

function renderWith(
  pending: PendingRecordingUploadDto,
  list: () => unknown = () => [pending],
  extra: { afterRemove?: PendingRecordingUploadDto[]; complete?: unknown } = {},
) {
  const resumed = { id: 'u1', partBytes: 8, partCount: 3, receivedParts: [1, 2, 3] };
  let isRemoved = false;
  mockApiByRoute({
    'GET /recording-uploads': () => (isRemoved ? (extra.afterRemove ?? []) : list()),
    'DELETE /recording-uploads/u1': () => {
      isRemoved = true;
    },
    'POST /recording-uploads': resumed,
    'POST /recording-uploads/u1/complete': () => extra.complete ?? LESSON,
  });
  render(
    <RecordingSection
      lessonId="l1"
      recordings={[]}
      onRecordings={vi.fn()}
      uploadLabel="Тайцзи"
    />,
  );
  return userEvent.setup();
}

async function resume(user: ReturnType<typeof userEvent.setup>) {
  const file = new File([new Uint8Array(20)], 'zanyatie.mp4', { type: 'video/mp4' });
  await user.upload(await screen.findByLabelText('Выбрать файл'), file);
}

const startBody = async () => {
  const find = () =>
    mockedApiFetch.mock.calls.find(
      ([path, init]) => path === '/recording-uploads' && init?.method === 'POST',
    );
  await waitFor(() => expect(find()).toBeDefined());
  return find()?.[1]?.body;
};

const details = () =>
  screen.getByText('Название и ссылка для каналов — необязательно').closest('details');

describe('RecordingSection — поля после перезагрузки вкладки', () => {
  it('название и ссылка с сервера — в полях, блок раскрыт, уходят в повторный старт', async () => {
    const user = renderWith({ ...PENDING, title: 'Разбор', url: URL_FROM_SERVER });

    expect(await screen.findByDisplayValue(URL_FROM_SERVER)).toBeInTheDocument();
    expect(screen.getByDisplayValue('Разбор')).toBeInTheDocument();
    await waitFor(() => expect(details()).toHaveAttribute('open'));

    await resume(user);
    expect(await startBody()).toMatchObject({ title: 'Разбор', url: URL_FROM_SERVER });
  });

  it('придержанный пост: текст на экране, повторный старт шлёт holdPost', async () => {
    const user = renderWith({ ...PENDING, holdPost: true });

    expect(await screen.findByText(HELD_TEXT)).toBeInTheDocument();
    await waitFor(() => expect(details()).toHaveAttribute('open'));

    await resume(user);
    expect(await startBody()).toMatchObject({ holdPost: true });
  });

  it('после загрузки с придержкой текст называет действия, доступные при пустом поле', async () => {
    const user = renderWith({ ...PENDING, holdPost: true });
    await screen.findByText(HELD_TEXT);

    await resume(user);

    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent(/Впишите её правильно в поле ниже/);
    expect(status).toHaveTextContent(/Открыть доступ по ссылке/);
    expect(screen.getByLabelText(/Ссылка на запись/)).toHaveValue('');
  });

  it('вписали ссылку заново — пост пойдёт с ней', async () => {
    const user = renderWith({ ...PENDING, holdPost: true });
    await screen.findByText(HELD_TEXT);

    await user.type(screen.getByLabelText(/Ссылка на запись/), URL_FROM_SERVER);
    expect(screen.queryByText(HELD_TEXT)).not.toBeInTheDocument();
    await resume(user);

    const body = await startBody();
    expect(body).toMatchObject({ url: URL_FROM_SERVER });
    expect(body).not.toHaveProperty('holdPost');
  });

  it('«Обойтись без своей ссылки» снимает придержку', async () => {
    const user = renderWith({ ...PENDING, holdPost: true });

    await user.click(
      await screen.findByRole('button', { name: 'Обойтись без своей ссылки' }),
    );
    await resume(user);

    expect(await startBody()).not.toHaveProperty('holdPost');
  });
});

// Находка ревью: подставленные поля принадлежат загрузке, а не занятию — без неё другой
// файл уходил бы с `holdPost`, и пост о новой записи не выходил.
describe('RecordingSection — загрузки, с которой пришли поля, больше нет', () => {
  const held = { ...PENDING, title: 'Разбор', holdPost: true as const };
  const fileOf = (size: number) =>
    new File([new Uint8Array(size)], 'drugoe.mp4', { type: 'video/mp4' });

  it('«Убрать загрузку»: новый файл уходит без holdPost и без прежнего названия', async () => {
    const user = renderWith({ ...held, url: URL_FROM_SERVER });
    await screen.findByDisplayValue(URL_FROM_SERVER);

    await user.click(screen.getByRole('button', { name: 'Убрать загрузку' }));
    const zone = await screen.findByLabelText('Выбрать файл записи');
    await waitFor(() => expect(screen.queryByDisplayValue('Разбор')).toBeNull());
    expect(screen.queryByDisplayValue(URL_FROM_SERVER)).toBeNull();
    await user.upload(zone, fileOf(21));

    const body = await startBody();
    expect(body).not.toHaveProperty('holdPost');
    expect(body).not.toHaveProperty('url', URL_FROM_SERVER);
  });

  it('«Начать заново» с другим файлом: holdPost не уходит', async () => {
    const user = renderWith(held);
    await screen.findByText(HELD_TEXT);

    await user.upload(screen.getByLabelText('Выбрать файл'), fileOf(21));
    await user.click(screen.getByRole('button', { name: 'Начать заново' }));

    expect(await startBody()).not.toHaveProperty('holdPost');
  });

  it('«Начать заново»: подставленная ссылка остаётся в поле и уходит с новым файлом', async () => {
    const user = renderWith({ ...PENDING, url: URL_FROM_SERVER });
    await screen.findByDisplayValue(URL_FROM_SERVER);

    await user.upload(screen.getByLabelText('Выбрать файл'), fileOf(21));
    await user.click(screen.getByRole('button', { name: 'Начать заново' }));

    expect(await startBody()).toMatchObject({ url: URL_FROM_SERVER });
  });

  it('«Начать заново»: следующая незаконченная не подменяет поля идущей загрузки', async () => {
    const first = { ...PENDING, url: URL_FROM_SERVER };
    const older = { ...PENDING, id: 'u2', url: 'https://youtu.be/old' };
    const user = renderWith(first, () => [first, older], {
      afterRemove: [older],
      complete: new Promise(() => {}),
    });
    await screen.findByDisplayValue(URL_FROM_SERVER);

    await user.upload(screen.getByLabelText('Выбрать файл'), fileOf(21));
    await user.click(screen.getByRole('button', { name: 'Начать заново' }));
    await startBody();

    expect(screen.getByLabelText(/Ссылка на запись/)).toHaveValue(URL_FROM_SERVER);
  });

  it('пропала из свежего списка (убрали на другом устройстве) — придержка снята', async () => {
    patchUploadSession(STORE_KEY, { restoredUploadId: 'u1', isPostHeld: true });
    const user = renderWith(held, () => []);

    await waitFor(() => expect(readUploadSession(STORE_KEY).isPostHeld).toBe(false));
    await user.upload(screen.getByLabelText('Выбрать файл записи'), fileOf(21));

    expect(await startBody()).not.toHaveProperty('holdPost');
  });
});

describe('RecordingSection — когда поля не подставляем', () => {
  it('загрузку ведёт другая вкладка — поля пусты; отпустила — подставились', async () => {
    let held = [{ name: 'recording-upload:u1' }];
    vi.stubGlobal('navigator', {
      locks: { query: vi.fn(() => Promise.resolve({ held })) },
    });
    renderWith({ ...PENDING, url: URL_FROM_SERVER });
    await screen.findByText(/Эта запись загружается в другой вкладке/);
    expect(screen.queryByDisplayValue(URL_FROM_SERVER)).toBeNull();

    held = [];
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });

    expect(await screen.findByDisplayValue(URL_FROM_SERVER)).toBeInTheDocument();
  });

  it('учитель начал печатать до ответа списка — ответ не затёр набранное', async () => {
    let answer!: (list: PendingRecordingUploadDto[]) => void;
    const user = renderWith(
      PENDING,
      () => new Promise<PendingRecordingUploadDto[]>((resolve) => (answer = resolve)),
    );
    const field = screen.getByLabelText(/Ссылка на запись/);
    await user.type(field, 'https://vk.com/v');

    act(() => answer([{ ...PENDING, title: 'Разбор', url: URL_FROM_SERVER }]));

    expect(await screen.findByDisplayValue('Разбор')).toBeInTheDocument();
    expect(field).toHaveValue('https://vk.com/v');
  });
});

describe('restoreUploadSession', () => {
  const server = { ...PENDING, title: 'С сервера', url: URL_FROM_SERVER };

  it('не затирает то, что учитель менял в этой вкладке, даже очищенное поле', () => {
    patchUploadSession(STORE_KEY, { url: '', isUrlTouched: true });

    restoreUploadSession(STORE_KEY, server);

    expect(readUploadSession(STORE_KEY)).toMatchObject({
      title: 'С сервера',
      url: '',
      isLinkRestored: false,
    });
  });

  it('одну и ту же загрузку второй раз не подставляет', () => {
    restoreUploadSession(STORE_KEY, server);
    patchUploadSession(STORE_KEY, { url: '' });

    restoreUploadSession(STORE_KEY, server);

    expect(readUploadSession(STORE_KEY).url).toBe('');
  });
});
