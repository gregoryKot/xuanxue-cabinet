// Заглушка сервера ссылки на запись для тестов (GET/POST/DELETE на одном пути).
// Ответ зависит от состояния и метода, а не от порядка вызовов: очередь
// `mockResolvedValueOnce` на apiFetch запрещена гейтом check-once-mock-ratchet
// (шапка test-support/apiFetchMock.ts). Сбой включается полем `faults` и
// выключается им же — например, чтобы «Повторить» увидел уже живой сервер.
import { mockedApiFetch } from './apiFetchMock';

export const SHARE_LINK_PATH = '/lesson-videos/v1/share-link';

export interface ShareLinkServer {
  token: string | null;
  views: number;
  inChannelPost?: boolean;
  hasStaleChannelPost?: boolean;
  /** После открытия в посте окажется прежняя ссылка. */
  staleAfterPost?: boolean;
  /** Что вернуть ошибкой по методу; `undefined` — метод работает. */
  faults: { get?: Error; post?: Error; delete?: Error };
  /** Токен, который выдаст следующий POST. */
  nextToken: string;
}

export function serveShareLink(
  initial: Pick<ShareLinkServer, 'token' | 'views' | 'inChannelPost'>,
  nextToken = 'b'.repeat(32),
): ShareLinkServer {
  const server: ShareLinkServer = { ...initial, faults: {}, nextToken };
  mockedApiFetch.mockImplementation((path: string, init?: { method?: string }) => {
    if (path !== SHARE_LINK_PATH)
      return Promise.reject(new Error(`неожиданный путь: ${path}`));
    const method = (init?.method ?? 'GET').toLowerCase();
    if (method === 'get' || method === 'post' || method === 'delete') {
      const fault = server.faults[method];
      if (fault) return Promise.reject(fault);
    }
    if (method === 'post') {
      server.token = server.nextToken;
      if (server.staleAfterPost) server.hasStaleChannelPost = true;
    }
    if (method === 'delete') server.token = null;
    const { token, views, inChannelPost, hasStaleChannelPost } = server;
    // POST, как настоящий сервер, из отметок о посте несёт только «прежняя ссылка».
    const flags = {
      ...(inChannelPost ? { inChannelPost } : {}),
      ...(hasStaleChannelPost ? { hasStaleChannelPost } : {}),
    };
    const body =
      method === 'delete'
        ? undefined
        : method === 'post'
          ? { token, views, ...(hasStaleChannelPost ? { hasStaleChannelPost } : {}) }
          : { token, views, ...flags };
    return Promise.resolve(body);
  });
  return server;
}
