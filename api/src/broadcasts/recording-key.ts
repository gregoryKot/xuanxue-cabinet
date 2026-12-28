// Ключ идемпотентности рассылки записи и признак «у записи один только файл» — чистая
// логика рядом с RecordingBroadcastService (юнит-тест без Mongo, CLAUDE.md «Тесты»).
import type { Recording } from '@xuanxue/shared';

/** Ключ: файл в кабинете (`videoId`) первым — одна запись, один пост, даже со
 * ссылкой рядом (ADR-0180); дальше url, затем file_id. Ключи разных видов не
 * пересекаются (hex ObjectId не https-адрес), у старых записей videoId нет.
 * `assertHasRecordingSource` (lessons.recording.ts) гарантирует, что хотя бы одно
 * поле есть. */
export function recordingKeyOf(recording: Recording): string | undefined {
  return recording.videoId ?? recording.url ?? recording.telegramFileId;
}

/** `videoId` записи, у которой нет ни внешней ссылки, ни файла у бота, иначе
 * `undefined`. Такой записи в `{ссылка}` идёт наш адрес `/r/<токен>` (ADR-0212):
 * свой источник у остальных есть, и ссылку без входа ради них не открываем. */
export function cabinetFileOnlyId(recording: Recording): string | undefined {
  const hasOwnSource =
    recording.url !== undefined || recording.telegramFileId !== undefined;
  return hasOwnSource ? undefined : recording.videoId;
}
