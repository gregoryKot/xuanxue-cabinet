// Адрес страницы в отчёте о сбое без секретов. Токен записи без входа (ADR-0204)
// лежит в самом пути `/r/<токен>`; сервер маскирует его и сам (api/src/logging/
// request-serializer.ts), но клиенту незачем отправлять секрет вовсе: отчёт
// про сбой, а не про ссылку.
import { PUBLIC_RECORDING_PATH_PREFIX } from '@xuanxue/shared';

const RECORDING_PATH_RE = new RegExp(`^${PUBLIC_RECORDING_PATH_PREFIX}/[^/?#]+`, 'i');

export function maskReportedPath(pathname: string): string {
  return pathname.replace(RECORDING_PATH_RE, `${PUBLIC_RECORDING_PATH_PREFIX}/:token`);
}
