// Маршруты записи занятия для общего загрузчика (ADR-0207): старт называет занятие,
// `complete` ставит запись и отдаёт занятие, части идут прежним адресом. Плюс две оговорки
// транспорта — поля, поменянные во время загрузки, и старый сервер на выкате.
// `…Once` не используется (check-once-mock-ratchet.mjs).
import { describe, expect, it, vi } from 'vitest';
import type { LessonDto, VideoUploadDto } from '@xuanxue/shared';
import { apiRoutePath } from '../api/apiRoute';
import { ApiError } from '../api/http';
import type * as HttpModule from '../api/http';
import { mockedApiFetch, resetApiFetchBetweenTests } from '../test-support/apiFetchMock';
import { mockApiByRoute } from '../test-support/mockApiByRoute';
import { lessonVideoTransport, START_FAILED_MESSAGE } from './lessonVideoTransport';

vi.mock('../api/http', async () => {
  const actual = await vi.importActual<typeof HttpModule>('../api/http');
  return { ...actual, apiFetch: vi.fn() };
});

resetApiFetchBetweenTests();

const SESSION: VideoUploadDto = {
  id: 'u1',
  partBytes: 8,
  partCount: 3,
  receivedParts: [],
};
const LESSON = {
  id: 'l1',
  recordings: [{ id: 'r1', title: '', videoId: 'u1' }],
} as LessonDto;
const START_INPUT = { sizeBytes: 20, fingerprint: '20:abc' };
const signal = new AbortController().signal;

describe('lessonVideoTransport — маршруты', () => {
  it('start: POST /recording-uploads с занятием, размером, отпечатком и полями', async () => {
    mockedApiFetch.mockResolvedValue(SESSION);
    const onStarted = vi.fn();
    const transport = lessonVideoTransport('l1', () => ({ title: 'Часть 1' }), {
      onStarted,
    });

    await transport.start(START_INPUT, { signal });

    expect(mockedApiFetch).toHaveBeenCalledWith(apiRoutePath('POST /recording-uploads'), {
      method: 'POST',
      body: { lessonId: 'l1', ...START_INPUT, title: 'Часть 1' },
      signal,
    });
    expect(onStarted).toHaveBeenCalledWith('u1');
  });

  it('uploadPart: PUT /lesson-videos/:id/parts/:n сырым телом, со своим таймаутом', async () => {
    mockedApiFetch.mockResolvedValue({ ...SESSION, receivedParts: [2] });
    const body = new Blob([new Uint8Array(8)]);
    const onUploadProgress = vi.fn();

    await lessonVideoTransport('l1', () => ({})).uploadPart('u1', 2, body, {
      signal,
      timeoutMs: 5000,
      onUploadProgress,
    });

    expect(mockedApiFetch).toHaveBeenCalledWith(
      apiRoutePath('PUT /lesson-videos/:id/parts/:n', { params: { id: 'u1', n: '2' } }),
      { method: 'PUT', body, signal, timeoutMs: 5000, onUploadProgress },
    );
  });

  it('complete: POST /recording-uploads/:videoId/complete, ответ — занятие целиком', async () => {
    mockedApiFetch.mockResolvedValue(LESSON);

    await expect(
      lessonVideoTransport('l1', () => ({})).complete(
        'u1',
        { poster: 'QkFTRTY0' },
        { signal },
      ),
    ).resolves.toEqual(LESSON);

    expect(mockedApiFetch).toHaveBeenCalledWith(
      apiRoutePath('POST /recording-uploads/:videoId/complete', {
        params: { videoId: 'u1' },
      }),
      { method: 'POST', body: { poster: 'QkFTRTY0' }, signal },
    );
  });
});

describe('lessonVideoTransport — «ссылка занята»', () => {
  it('409 на complete сообщает экрану и отдаёт ошибку загрузчику как есть', async () => {
    const taken = new ApiError('Ссылка занята.', 409, 'conflict');
    mockedApiFetch.mockRejectedValue(taken);
    const onLinkTaken = vi.fn();

    const failure = lessonVideoTransport('l1', () => ({}), { onLinkTaken }).complete(
      'u1',
      {},
      { signal },
    );

    await expect(failure).rejects.toBe(taken);
    expect(onLinkTaken).toHaveBeenCalledTimes(1);
  });

  it('другой отказ на complete экрану «ссылку» не сообщает', async () => {
    mockedApiFetch.mockRejectedValue(new ApiError('Нет.', 404, 'not_found'));
    const onLinkTaken = vi.fn();

    const failure = lessonVideoTransport('l1', () => ({}), { onLinkTaken }).complete(
      'u1',
      {},
      { signal },
    );

    await expect(failure).rejects.toBeInstanceOf(ApiError);
    expect(onLinkTaken).not.toHaveBeenCalled();
  });

  it('не-ApiError сбой и экран без слушателя не ломают передачу ошибки', async () => {
    const boom = new Error('boom');
    mockedApiFetch.mockRejectedValue(boom);

    const failure = lessonVideoTransport('l1', () => ({})).complete('u1', {}, { signal });

    await expect(failure).rejects.toBe(boom);
  });

  it('409 без слушателя — та же ошибка', async () => {
    const taken = new ApiError('Ссылка занята.', 409, 'conflict');
    mockedApiFetch.mockRejectedValue(taken);

    const failure = lessonVideoTransport('l1', () => ({})).complete('u1', {}, { signal });

    await expect(failure).rejects.toBe(taken);
  });
});

describe('lessonVideoTransport — поля во время загрузки', () => {
  const FIELDS_PATHS = {
    'POST /recording-uploads': SESSION,
    'POST /recording-uploads/u1/complete': LESSON,
  };

  it('поля не менялись — complete идёт без повторного старта', async () => {
    mockApiByRoute(FIELDS_PATHS);
    const transport = lessonVideoTransport('l1', () => ({ title: 'А' }));
    await transport.start(START_INPUT, { signal });

    await transport.complete('u1', {}, { signal });

    expect(mockedApiFetch).toHaveBeenCalledTimes(2);
  });

  it('поменяли название после старта — перед complete тот же старт уходит с новым', async () => {
    mockApiByRoute(FIELDS_PATHS);
    let fields = { title: 'А' };
    const transport = lessonVideoTransport('l1', () => fields);
    await transport.start(START_INPUT, { signal });
    fields = { title: 'Б' };

    await transport.complete('u1', {}, { signal });

    const calls = mockedApiFetch.mock.calls.map(([path, init]) => [path, init?.body]);
    expect(calls).toEqual([
      ['/recording-uploads', { lessonId: 'l1', ...START_INPUT, title: 'А' }],
      ['/recording-uploads', { lessonId: 'l1', ...START_INPUT, title: 'Б' }],
      ['/recording-uploads/u1/complete', {}],
    ]);
  });

  it('повторный старт упал по сети — следующий complete шлёт его снова, а не привязывает старые поля', async () => {
    let isDown = false;
    mockApiByRoute({
      'POST /recording-uploads': () => {
        if (isDown) throw new ApiError('Нет связи.', 0, 'network');
        return SESSION;
      },
      'POST /recording-uploads/u1/complete': LESSON,
    });
    let fields = { title: 'А' };
    const transport = lessonVideoTransport('l1', () => fields);
    await transport.start(START_INPUT, { signal });
    fields = { title: 'Б' };
    isDown = true;

    await expect(transport.complete('u1', {}, { signal })).rejects.toThrow('Нет связи.');
    isDown = false;
    await transport.complete('u1', {}, { signal });

    const starts = mockedApiFetch.mock.calls
      .filter(([path]) => path === '/recording-uploads')
      .map(([, init]) => (init?.body as { title: string }).title);
    expect(starts).toEqual(['А', 'Б', 'Б']);
  });

  it('complete без старта в этом транспорте (докачка после перезагрузки) — сразу complete', async () => {
    mockApiByRoute(FIELDS_PATHS);

    await lessonVideoTransport('l1', () => ({ title: 'Б' })).complete(
      'u1',
      {},
      { signal },
    );

    expect(mockedApiFetch).toHaveBeenCalledTimes(1);
  });
});

describe('lessonVideoTransport — выкат', () => {
  it.each([
    ['Cannot POST /api/recording-uploads', 'not_found'],
    ['Сервер не ответил. Попробуйте ещё раз.', 'unknown'],
  ] as const)(
    'старый сервер на новый адрес («%s») — «попробуйте ещё раз», не «занятие не найдено»',
    async (message, code) => {
      mockedApiFetch.mockRejectedValue(new ApiError(message, 404, code));

      const failure = lessonVideoTransport('l1', () => ({})).start(START_INPUT, {
        signal,
      });

      await expect(failure).rejects.toMatchObject({
        message: START_FAILED_MESSAGE,
        status: 404,
      });
    },
  );

  it('настоящее «занятие не найдено» сервер — его текст доходит как есть', async () => {
    const notFound = new ApiError(
      'Дата занятия не найдена. Обновите расписание.',
      404,
      'not_found',
    );
    mockedApiFetch.mockRejectedValue(notFound);

    const failure = lessonVideoTransport('l1', () => ({})).start(START_INPUT, { signal });

    await expect(failure).rejects.toBe(notFound);
  });

  it('иная ошибка старта не подменяется', async () => {
    const offline = new ApiError('Нет связи.', 0, 'network');
    mockedApiFetch.mockRejectedValue(offline);

    const failure = lessonVideoTransport('l1', () => ({})).start(START_INPUT, { signal });

    await expect(failure).rejects.toBe(offline);
  });
});
