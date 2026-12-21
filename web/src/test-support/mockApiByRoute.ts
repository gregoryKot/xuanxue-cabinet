// Ответы сети по методу и точному пути, без query: `'POST /recording-uploads'` и
// `'GET /recording-uploads'` — разные записи, чего префиксный `mockApiByPath` не умеет.
// Значение — готовый ответ, `Error` (путь отвечает ошибкой), `Promise` (ответ придёт
// позже) или функция, которой передают тело запроса. Как и у `mockApiByPath`, очередей
// `…Once` нет: порядок запросов ничего не решает (check-once-mock-ratchet.mjs).
import { mockedApiFetch } from './apiFetchMock';

type RouteFunction = (body: unknown) => unknown;

export function mockApiByRoute(routes: Record<string, unknown>): void {
  mockedApiFetch.mockImplementation(
    (path: string, init?: { method?: string; body?: unknown }) => {
      const key = `${init?.method ?? 'GET'} ${path.split('?')[0]}`;
      if (!(key in routes))
        return Promise.reject(new Error(`неожиданный запрос: ${key}`));
      const handler = routes[key];
      const value =
        typeof handler === 'function' ? (handler as RouteFunction)(init?.body) : handler;
      return value instanceof Error ? Promise.reject(value) : Promise.resolve(value);
    },
  );
}
