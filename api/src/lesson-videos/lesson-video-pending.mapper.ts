// Маппер незавершённой загрузки записи → PendingRecordingUploadDto (ADR-0209).
// Явный набор полей: имя файла у загрузки не хранится, а `key`, `uploadId` и
// `fingerprint` наружу не уходят — адрес объекта в R2 не должен утечь мимо подписанной
// ссылки. Части и их размер берём у общего маппера загрузки, второго подсчёта нет.
import type { PendingRecordingUploadDto } from '@xuanxue/shared';
import { toIsoUtc } from '../common/iso-date';
import { toVideoUploadDto } from '../video-uploads/video-upload.mapper';
import type { RawLeanLessonVideo } from './lesson-video.mapper';

/** Загрузка с занятием: фильтр списка берёт только такие, поэтому `lessonId` есть. */
export type RawLeanPendingUpload = RawLeanLessonVideo & {
  lessonId: NonNullable<RawLeanLessonVideo['lessonId']>;
};

export function toPendingRecordingUploadDto(
  doc: RawLeanPendingUpload,
): PendingRecordingUploadDto {
  return {
    ...toVideoUploadDto(doc),
    lessonId: doc.lessonId.toString(),
    sizeBytes: doc.sizeBytes,
    ...(doc.title === undefined ? {} : { title: doc.title }),
    ...(doc.url === undefined ? {} : { url: doc.url }),
    ...(doc.holdPost ? { holdPost: true as const } : {}),
    createdAt: toIsoUtc(doc.createdAt),
    updatedAt: toIsoUtc(doc.updatedAt),
  };
}
