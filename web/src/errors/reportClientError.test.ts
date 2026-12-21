// Тест отправки отчёта о сбое (ADR-0071). Защиты (потолок, дубли, «не
// зацикливаться») живут в модульном состоянии — вместо экспорта функции
// сброса только для тестов (knip уронил бы CI на экспорт без рантайм-
// импортёра) на каждый тест берём свежий модуль через vi.resetModules() +
// динамический import().
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLIENT_ERROR_LIMITS } from '@xuanxue/shared';
import type * as HttpModule from '../api/http';
// Потолок тела keepalive — одна константа на весь кабинет (http.ts, аудит
// 2026-10-01 F43), не свой литерал в тесте.
import { KEEPALIVE_BODY_MAX_BYTES } from '../api/http';
import type { reportClientError as reportClientErrorType } from './reportClientError';

vi.mock('../api/http', async (importOriginal) => ({
  ...(await importOriginal<typeof HttpModule>()),
  apiFetch: vi.fn(),
}));

let reportClientError: typeof reportClientErrorType;
let apiFetchMock: ReturnType<typeof vi.fn>;
let ApiError: typeof HttpModule.ApiError;

/** Тело последнего запроса — apiFetch(path, { method, body }). */
function lastRequestBody(): { kind: string; message: string; path: string } {
  const call = apiFetchMock.mock.calls.at(-1) as [string, { body: unknown }];
  return call[1].body as { kind: string; message: string; path: string };
}

beforeAll(() => {
  // Единый адрес для всех тестов файла — «path берётся из адреса страницы»
  // проверяется отдельным тестом ниже, тут же просто фиксируем окружение.
  const originalLocation = window.location;
  Object.defineProperty(window, 'location', {
    value: { ...originalLocation, pathname: '/planning' },
    configurable: true,
    writable: true,
  });
});

beforeEach(async () => {
  vi.resetModules();
  const http = await import('../api/http');
  // vi.mock создаёт apiFetch один раз на файл — resetModules освежает
  // reportClientError.ts (счётчики, Set дублей), но не сам мок: без явного
  // mockReset его история звонков и заданный mockResolvedValue/mockRejectedValue
  // утекали бы из теста в тест (так и падало на первом прогоне).
  apiFetchMock = vi.mocked(http.apiFetch);
  apiFetchMock.mockReset();
  ApiError = http.ApiError;
  ({ reportClientError } = await import('./reportClientError'));
});

describe('reportClientError', () => {
  it('шлёт POST /client-errors с телом ровно из трёх полей, путь — из адреса страницы', async () => {
    apiFetchMock.mockResolvedValue(undefined);

    await reportClientError('render', new Error('упал экран'));

    expect(apiFetchMock).toHaveBeenCalledTimes(1);
    const [path, init] = apiFetchMock.mock.calls[0] as [string, { method: string }];
    expect(path).toBe('/client-errors');
    expect(init.method).toBe('POST');
    expect(lastRequestBody()).toEqual({
      kind: 'render',
      message: 'упал экран',
      path: '/planning',
    });
  });

  it('токен записи без входа в адресе страницы не уходит в отчёте (ADR-0204)', async () => {
    apiFetchMock.mockResolvedValue(undefined);
    const token = 'Ab_-'.repeat(8);
    const location = window.location;
    Object.defineProperty(window, 'location', {
      value: { ...location, pathname: `/r/${token}` },
      configurable: true,
      writable: true,
    });

    try {
      await reportClientError('render', new Error('упал экран'));
    } finally {
      Object.defineProperty(window, 'location', {
        value: location,
        configurable: true,
        writable: true,
      });
    }

    expect(lastRequestBody().path).toBe('/r/:token');
  });

  it('для не-Error значения шлёт его строковое представление', async () => {
    apiFetchMock.mockResolvedValue(undefined);

    await reportClientError('unhandled', 'просто строка');

    expect(lastRequestBody().message).toBe('просто строка');
  });

  it('длинное сообщение обрезается по CLIENT_ERROR_LIMITS.message', async () => {
    apiFetchMock.mockResolvedValue(undefined);
    const longMessage = 'ж'.repeat(CLIENT_ERROR_LIMITS.message + 50);

    await reportClientError('render', new Error(longMessage));

    expect(lastRequestBody().message.length).toBe(CLIENT_ERROR_LIMITS.message);
  });

  it('ApiError не пересказывается — сервер уже знает о своей ошибке (ADR-0053)', async () => {
    apiFetchMock.mockResolvedValue(undefined);

    await reportClientError(
      'unhandled',
      new ApiError('Сервер не ответил', 500, 'internal_error'),
    );

    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  it('сетевой сбой (status: 0 — офлайн) тоже не пересказывается', async () => {
    apiFetchMock.mockResolvedValue(undefined);

    await reportClientError(
      'unhandled',
      new ApiError('Нет связи с сервером.', 0, 'network'),
    );

    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  it('пока летит предыдущий отчёт, новый не начинаем', async () => {
    let resolveFirst: () => void = () => {};
    apiFetchMock.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveFirst = resolve;
        }),
    );

    const first = reportClientError('render', new Error('первый'));
    // Синхронно, пока первый отчёт ещё не долетел до ответа сервера —
    // reportInFlight должен блокировать второй запрос, а не поставить его в очередь.
    const second = reportClientError('unhandled', new Error('второй'));
    resolveFirst();
    await Promise.all([first, second]);

    expect(apiFetchMock).toHaveBeenCalledTimes(1);
  });

  it('дубль (тот же вид, адрес и текст) за загрузку страницы уходит один раз', async () => {
    apiFetchMock.mockResolvedValue(undefined);

    await reportClientError('render', new Error('одно и то же'));
    await reportClientError('render', new Error('одно и то же'));

    expect(apiFetchMock).toHaveBeenCalledTimes(1);
  });

  it('разные сообщения дублями не считаются', async () => {
    apiFetchMock.mockResolvedValue(undefined);

    await reportClientError('render', new Error('первое'));
    await reportClientError('render', new Error('второе'));

    expect(apiFetchMock).toHaveBeenCalledTimes(2);
  });

  it('потолок — не больше 3 отчётов за загрузку страницы', async () => {
    apiFetchMock.mockResolvedValue(undefined);

    await reportClientError('render', new Error('первая'));
    await reportClientError('render', new Error('вторая'));
    await reportClientError('render', new Error('третья'));
    await reportClientError('render', new Error('четвёртая'));

    expect(apiFetchMock).toHaveBeenCalledTimes(3);
  });

  // lazyRoute.ts ждёт отчёт перед перезагрузкой страницы: без таймаута
  // медленный ответ сервера оставил бы человека на скелетоне до таймаута
  // браузера.
  it('запрос уходит с таймаутом — отчёт не висит бесконечно', async () => {
    apiFetchMock.mockResolvedValue(undefined);

    await reportClientError('render', new Error('упал экран'));

    const [, init] = apiFetchMock.mock.calls[0] as [string, { signal?: AbortSignal }];
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(init.signal?.aborted).toBe(false);
  });

  // Самый частый случай — «экран сломался, человек закрыл вкладку»: без
  // keepalive браузер обрывает отчёт вместе с документом (ADR-0071).
  it('отчёт уходит с keepalive — закрытая вкладка его не обрывает', async () => {
    apiFetchMock.mockResolvedValue(undefined);

    await reportClientError('render', new Error('упал экран'));

    const [, init] = apiFetchMock.mock.calls[0] as [string, { keepalive?: boolean }];
    expect(init.keepalive).toBe(true);
  });

  // Потолок спецификации на keepalive: 64 КиБ на все живые keepalive-запросы
  // разом. Тест держит комментарий-«почему» в reportClientError.ts честным —
  // выросшие CLIENT_ERROR_LIMITS уронят его, а не доставку отчётов.
  it('тело отчёта предельной длины остаётся далеко под потолком keepalive', async () => {
    apiFetchMock.mockResolvedValue(undefined);
    // Кириллица и кавычка — худший случай для JSON: два байта на знак,
    // экранирование сверху.
    const longMessage = '«ж»'.repeat(CLIENT_ERROR_LIMITS.message);

    await reportClientError('render', new Error(longMessage));

    const bodyBytes = new TextEncoder().encode(JSON.stringify(lastRequestBody())).length;
    expect(bodyBytes).toBeLessThan(KEEPALIVE_BODY_MAX_BYTES / 8);
  });

  it('отказ apiFetch не бросает наружу и не порождает второй отчёт того же сбоя', async () => {
    apiFetchMock.mockRejectedValue(new Error('офлайн'));

    await expect(
      reportClientError('render', new Error('упал экран')),
    ).resolves.toBeUndefined();
    // Тот же сбой ещё раз — сеть по-прежнему недоступна, но повторной
    // попытки быть не должно (см. комментарий-«почему» в reportClientError.ts).
    await reportClientError('render', new Error('упал экран'));

    expect(apiFetchMock).toHaveBeenCalledTimes(1);
  });
});
