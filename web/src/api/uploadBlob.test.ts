// XHR-путь загрузки части (uploadBlob.ts) обязан вести себя как fetch-путь
// apiFetch (http.ts): тот же ApiError на каждый исход, те же заголовки. Тест
// «зеркало ошибок» прогоняет один и тот же ответ сервера через оба пути и
// сравнивает ошибки поле в поле — расхождение, из-за которого повтор части
// принял бы 4xx за сетевой сбой, ловится здесь, а не на проде.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CSRF_HEADER } from '@xuanxue/shared';
import { ApiError, apiFetch, setUnauthorizedListener } from './http';

const TIMEOUT_MS = 1_000;
const BODY = new Blob([new Uint8Array(8)], { type: 'application/octet-stream' });

type Outcome =
  | { kind: 'response'; status: number; text: string; headers?: Record<string, string> }
  | { kind: 'network' }
  | { kind: 'timeout' }
  | { kind: 'abort' };

class FakeXhr {
  static last: FakeXhr | null = null;
  static outcome: Outcome = { kind: 'network' };
  readonly requestHeaders: Record<string, string> = {};
  readonly upload: { onprogress: ((event: { loaded: number }) => void) | null } = {
    onprogress: null,
  };
  method = '';
  url = '';
  withCredentials = false;
  timeout = 0;
  status = 0;
  responseText = '';
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  private responseHeaders: Record<string, string> = {};

  constructor() {
    FakeXhr.last = this;
  }
  open(method: string, url: string): void {
    this.method = method;
    this.url = url;
  }
  setRequestHeader(name: string, value: string): void {
    this.requestHeaders[name] = value;
  }
  getResponseHeader(name: string): string | null {
    return this.responseHeaders[name] ?? null;
  }
  abort(): void {
    this.onabort?.();
  }
  send(): void {
    const outcome = FakeXhr.outcome;
    if (outcome.kind === 'response') {
      this.status = outcome.status;
      this.responseText = outcome.text;
      this.responseHeaders = outcome.headers ?? {};
      queueMicrotask(() => this.onload?.());
    } else if (outcome.kind === 'network') queueMicrotask(() => this.onerror?.());
    else if (outcome.kind === 'timeout') queueMicrotask(() => this.ontimeout?.());
    // 'abort': ждём, пока вызывающий отменит signal.
  }
}

function fetchFor(outcome: Outcome) {
  return vi.fn((_url: string, options: RequestInit) => {
    if (outcome.kind === 'response') {
      return Promise.resolve({
        ok: outcome.status >= 200 && outcome.status < 300,
        status: outcome.status,
        headers: { get: (name: string) => outcome.headers?.[name] ?? null },
        json: () => Promise.resolve().then(() => JSON.parse(outcome.text) as unknown),
      } as Response);
    }
    if (outcome.kind === 'network')
      return Promise.reject(new TypeError('Failed to fetch'));
    return new Promise((_resolve, reject) => {
      options.signal?.addEventListener('abort', () =>
        reject(new DOMException('', 'AbortError')),
      );
    });
  });
}

type ErrorShape = Pick<
  ApiError,
  'message' | 'status' | 'code' | 'details' | 'requestId' | 'retryAfterSec'
>;
function shapeOf(error: unknown): ErrorShape {
  expect(error).toBeInstanceOf(ApiError);
  const { message, status, code, details, requestId, retryAfterSec } = error as ApiError;
  return { message, status, code, details, requestId, retryAfterSec };
}

async function viaFetch(outcome: Outcome): Promise<unknown> {
  vi.stubGlobal('fetch', fetchFor(outcome));
  const controller = new AbortController();
  const promise = apiFetch('/video/parts/1', {
    method: 'PUT',
    body: BODY,
    signal: controller.signal,
    timeoutMs: TIMEOUT_MS,
  }).catch((error: unknown) => error);
  if (outcome.kind === 'abort') controller.abort();
  if (outcome.kind === 'timeout') await vi.advanceTimersByTimeAsync(TIMEOUT_MS);
  return promise;
}

async function viaXhr(outcome: Outcome): Promise<unknown> {
  FakeXhr.outcome = outcome;
  const controller = new AbortController();
  const promise = apiFetch('/video/parts/1', {
    method: 'PUT',
    body: BODY,
    signal: controller.signal,
    timeoutMs: TIMEOUT_MS,
    onUploadProgress: () => undefined,
  }).catch((error: unknown) => error);
  if (outcome.kind === 'abort') controller.abort();
  return promise;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  setUnauthorizedListener(null);
});

const ENVELOPE = JSON.stringify({
  statusCode: 409,
  code: 'conflict',
  message: 'Часть уже принята.',
  details: ['часть 2'],
  requestId: 'req-1',
});

describe('uploadBlob — зеркало ошибок apiFetch', () => {
  const cases: [string, Outcome][] = [
    ['конверт 4xx', { kind: 'response', status: 409, text: ENVELOPE }],
    [
      '503 с Retry-After',
      {
        kind: 'response',
        status: 503,
        text: JSON.stringify({
          statusCode: 503,
          code: 'unavailable',
          message: 'Занято.',
        }),
        headers: { 'Retry-After': '7' },
      },
    ],
    ['5xx не JSON (прокси)', { kind: 'response', status: 502, text: '<html>bad</html>' }],
    ['пустое тело ошибки', { kind: 'response', status: 500, text: '' }],
    ['обрыв сети', { kind: 'network' }],
    ['таймаут', { kind: 'timeout' }],
    ['отмена вызывающим', { kind: 'abort' }],
  ];

  it.each(cases)('%s — тот же ApiError, что у fetch', async (_name, outcome) => {
    vi.useFakeTimers();
    vi.stubGlobal('XMLHttpRequest', FakeXhr);

    const fromFetch = shapeOf(await viaFetch(outcome));
    const fromXhr = shapeOf(await viaXhr(outcome));

    expect(fromXhr).toEqual(fromFetch);
  });

  it('401 будит тот же слушатель сессии, что и fetch-путь', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
    const listener = vi.fn();
    setUnauthorizedListener(listener);

    await viaXhr({
      kind: 'response',
      status: 401,
      text: JSON.stringify({ statusCode: 401 }),
    });

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('200 с не-JSON телом — отказ разбора, как у fetch (SyntaxError, не ApiError)', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr);

    const error = await viaXhr({ kind: 'response', status: 200, text: '<html>' });

    expect(error).toBeInstanceOf(SyntaxError);
  });

  it('успех: тело ответа как JSON, 204 — undefined', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr);

    await expect(
      viaXhr({ kind: 'response', status: 200, text: '{"id":"u1"}' }),
    ).resolves.toEqual({
      id: 'u1',
    });
    await expect(
      viaXhr({ kind: 'response', status: 204, text: '' }),
    ).resolves.toBeUndefined();
  });
});

describe('uploadBlob — запрос', () => {
  it('те же заголовки, что у fetch-пути: тип тела, accept и CSRF; cookie и таймаут', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
    const fetchMock = fetchFor({ kind: 'response', status: 200, text: '{}' });
    vi.stubGlobal('fetch', fetchMock);

    await apiFetch('/video/parts/1', { method: 'PUT', body: BODY });
    await viaXhr({ kind: 'response', status: 200, text: '{}' });

    const fetchHeaders = (fetchMock.mock.calls[0]?.[1] as RequestInit).headers;
    expect(FakeXhr.last?.requestHeaders).toEqual(fetchHeaders);
    expect(FakeXhr.last?.requestHeaders[CSRF_HEADER]).toBe('fetch');
    expect(FakeXhr.last?.url).toBe('/api/video/parts/1');
    expect(FakeXhr.last?.method).toBe('PUT');
    expect(FakeXhr.last?.withCredentials).toBe(true);
    expect(FakeXhr.last?.timeout).toBe(TIMEOUT_MS);
  });

  it('прогресс отправки доходит до колбэка и не превышает размер тела', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
    FakeXhr.outcome = { kind: 'abort' };
    const loaded: number[] = [];
    const controller = new AbortController();
    const promise = apiFetch('/video/parts/1', {
      method: 'PUT',
      body: BODY,
      signal: controller.signal,
      onUploadProgress: (bytes) => loaded.push(bytes),
    }).catch(() => undefined);

    FakeXhr.last?.upload.onprogress?.({ loaded: 3 });
    FakeXhr.last?.upload.onprogress?.({ loaded: 999 });
    controller.abort();
    await promise;

    expect(loaded).toEqual([3, BODY.size]);
  });

  it('уже отменённый signal — сетевой ApiError, XHR не создаётся', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
    FakeXhr.last = null;
    const controller = new AbortController();
    controller.abort();

    const error = await apiFetch('/video/parts/1', {
      method: 'PUT',
      body: BODY,
      signal: controller.signal,
      onUploadProgress: () => undefined,
    }).catch((caught: unknown) => caught);

    expect(shapeOf(error).code).toBe('network');
    expect(FakeXhr.last).toBeNull();
  });
});
