// Незаконченная загрузка записи глазами экрана (ADR-0209): сколько уже принято и тот ли
// файл выбрали снова. Чистые функции без сети и разметки.
import type { PendingRecordingUploadDto } from '@xuanxue/shared';
import { uploadPercent } from '../video-upload/uploadProgressText';

/** Процент по принятым частям ответа сервера; не выше 99, как и у идущей загрузки. */
export function pendingUploadPercent(upload: PendingRecordingUploadDto): number {
  return uploadPercent({
    confirmedBytes: Math.min(
      upload.receivedParts.length * upload.partBytes,
      upload.sizeBytes,
    ),
    inFlightBytes: 0,
    totalBytes: upload.sizeBytes,
  });
}

/** Имя файла мы не храним, отпечаток наружу не отдаём: размер — единственное, что видно
 * без загрузки. Другой размер — точно другой файл; тот же размер сервер сверит сам по
 * отпечатку и начнёт загрузку заново, если файл не тот. */
export function isDifferentFile(upload: PendingRecordingUploadDto, file: File): boolean {
  return file.size !== upload.sizeBytes;
}
