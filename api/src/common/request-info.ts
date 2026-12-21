// Что берётся из входящего запроса для лога и для алёрта админу: код
// обращения и путь без query. Двое потребителей — DomainExceptionFilter
// (неизвестная ошибка сервера, ADR-0053) и ClientErrorsController/Service
// (сбой в браузере, ADR-0071), поэтому не приватные функции внутри фильтра, а
// общий модуль (CLAUDE.md «Одна механика — один компонент»). Пара к
// error-info.ts рядом.
import { randomUUID } from 'crypto';
import { maskSecretPath } from '../logging/request-serializer';
import { asSingleHeader } from './http-headers';

// Минимальный интерфейс вместо @types/express (его нет в зависимостях api/):
// `req.id` пишет pino-http (logging.module.ts), `req.method`/`req.url` —
// сам Node. `headers` — опционально: часть потребителей (buildHost в
// domain-exception.filter.spec.ts) собирает запрос без них.
export interface RequestLike {
  id?: unknown;
  method?: unknown;
  url?: unknown;
  headers?: Record<string, string | string[] | undefined>;
}

/** Заголовок сквозной трассировки запроса (CLAUDE.md «Логи»). Третий
 * потребитель — raw-upload-concurrency.ts: та middleware стоит в
 * express-стеке РАНЬШЕ внутреннего роутера Nest (а значит и раньше
 * pino-http, который обычно пишет `req.id`), поэтому не может прочитать
 * `req.id` — читает заголовок тем же способом, что и логирование. */
export const REQUEST_ID_HEADER = 'x-request-id' as const;

/** Код из входящего заголовка `x-request-id` или новый `randomUUID()` —
 * та же логика, что genReqId в logging/logging.module.ts (общий, чтобы не
 * разъезжались два способа завести код обращения, CLAUDE.md «Дубли»). */
export function incomingRequestId(header: string | string[] | undefined): string {
  const value = Array.isArray(header) ? header[0] : header;
  return typeof value === 'string' && value.length > 0 ? value : randomUUID();
}

/** Код обращения из `x-request-id` — он же в теле ошибки у пользователя и в
 * каждой строке лога (CLAUDE.md «Логи»). `undefined` вместо приведения к
 * строке: «undefined» в тексте алёрта выглядит как найденный код, которого
 * нет. */
export function requestIdOf(request: RequestLike): string | undefined {
  return typeof request.id === 'string' ? request.id : undefined;
}

/** Путь без query-строки: там бывают токены входа (`?join=`, `?token=` —
 * SECURITY §6). Редакция лога вырезает их поштучно
 * (logging/request-serializer.ts), но этот путь идёт ещё и в текст алёрта
 * админу — проще убрать query целиком. Заодно отрезается фрагмент (`#…`):
 * вход через Telegram приносит `#tgAuthResult=` прямо в адресе вкладки
 * (ADR-0028), и адрес упавшего экрана мог бы притащить его с собой. */
export function pathWithoutQuery(url: string): string {
  const cut = url.search(/[?#]/);
  // Токен записи без входа лежит в пути (ADR-0204) — убрать query его не спасает.
  return maskSecretPath(cut === -1 ? url : url.slice(0, cut));
}

/** User-Agent запроса — для журнала сбоев (ADR-0132): по нему видно браузер
 * и телефон человека, у которого что-то упало. `undefined`, не строка
 * «undefined», тем же приёмом, что requestIdOf выше — заголовка может не
 * быть вовсе (запрос без браузера, синтетический вызов теста). */
export function userAgentOf(request: RequestLike): string | undefined {
  return asSingleHeader(request.headers?.['user-agent']);
}

// Сегмент пути, который в сигнатуре дедупа заменяется на `:id`: ObjectId
// (24 hex), UUID, чистое число (`/parts/3`).
const ID_SEGMENT_RE =
  /^(?:[0-9a-f]{24}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\d+)$/i;

/** Путь-шаблон для сигнатуры дедупа алёртов (ADR-0053): один сбой у 60
 * учеников на `/api/attempts/<id>/answers` — одна сигнатура, а не 60, иначе
 * часовой потолок сгорал бы за секунды (аудит 2026-10-01, F65). Только для
 * сигнатуры: в тексте сообщения и в журнале id остаётся — по нему ищут сбой.
 * Регулярка, а не `req.route.path` Express: RequestLike сознательно не знает
 * Express, а чистая функция тестируется без HTTP. */
export function alertSignaturePath(path: string): string {
  return path
    .split('/')
    .map((segment) => (ID_SEGMENT_RE.test(segment) ? ':id' : segment))
    .join('/');
}
