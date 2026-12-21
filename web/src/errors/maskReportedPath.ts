// Адрес страницы в отчёте о сбое без секретов. Токен записи без входа (ADR-0204)
// лежит в самом пути `/r/<токен>`; сервер маскирует его и сам (api/src/logging/
// request-serializer.ts), но клиенту незачем отправлять секрет вовсе: отчёт
// про сбой, а не про ссылку.
import { PUBLIC_RECORDING_PATH_PREFIX } from '@xuanxue/shared';

// Начало строки: путь `/r/<токен>` или абсолютный адрес `https://хост/r/<токен>`.
// Регистр не важен: react-router открывает и `/R/<токен>`.
const RECORDING_PATH_RE = new RegExp(
  `^((?:[a-z][a-z0-9+.-]*://[^/?#]+)?)${PUBLIC_RECORDING_PATH_PREFIX}/[^/?#]+`,
  'i',
);

/** Путь или адрес без токена записи: всё после `/r/` до следующего `/`, `?`, `#`
 * заменяется на `:token`. Строки без такого пути возвращаются как были. */
export function maskReportedPath(pathOrUrl: string): string {
  return pathOrUrl.replace(RECORDING_PATH_RE, `$1${PUBLIC_RECORDING_PATH_PREFIX}/:token`);
}
