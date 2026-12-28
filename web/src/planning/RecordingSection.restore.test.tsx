// Находка ревью ADR-0212: вкладка перезагрузилась посреди загрузки, поля опустели, и
// повторный старт стирал на сервере ссылку учителя и придержанный пост. Новая вкладка —
// пустая сессия (recordingUploadSession.ts) и незаконченная загрузка с сервера.
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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

function renderWith(pending: PendingRecordingUploadDto) {
  const resumed = { id: 'u1', partBytes: 8, partCount: 3, receivedParts: [1, 2, 3] };
  mockApiByRoute({
    'GET /recording-uploads': [pending],
    'POST /recording-uploads': resumed,
    'POST /recording-uploads/u1/complete': LESSON,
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
