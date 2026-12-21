// Общее у fetch-пути (http.ts) и XHR-пути (uploadBlob.ts): заголовки запроса и
// то, что приложение запоминает из любого ответа. Один модуль, чтобы два пути
// не разъехались: заголовок, добавленный в одном, не должен пропасть в другом.
import { APP_VERSION_HEADER, CSRF_HEADER, isMutatingMethod } from '@xuanxue/shared';
import { noteAppVersion } from './appVersion';
import { noteServerDate } from './serverClock';

/** Заголовки запроса к API: тип тела и CSRF-заголовок мутирующих методов
 * (SECURITY §2, ADR-0012 — кросс-доменная форма его не поставит). Тело `Blob`
 * идёт сырым, со своим типом; остальное — JSON. */
export function buildApiHeaders(method: string, body: unknown): Record<string, string> {
  const headers: Record<string, string> = { accept: 'application/json' };
  if (body instanceof Blob) headers['content-type'] = body.type;
  else if (body !== undefined) headers['content-type'] = 'application/json';
  if (isMutatingMethod(method)) headers[CSRF_HEADER] = 'fetch';
  return headers;
}

/** До проверок статуса: версия сборки (ADR-0101) едет и в ответе об ошибке, а
 * деплой не должен остаться незамеченным только потому, что запрос упал. Часы
 * сервера для отсчёта дедлайна (serverClock.ts, аудит 2026-10-01): заголовок
 * Date есть у каждого ответа, в том числе об ошибке. */
export function noteApiResponse(getHeader: (name: string) => string | null): void {
  noteAppVersion(getHeader(APP_VERSION_HEADER));
  noteServerDate(getHeader('date'), Date.now());
}
