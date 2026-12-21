// Число для админа (ADR-0208): сколько записей загружено файлом за период и сколько
// загрузок сейчас не закончены. Два countDocuments, без выгрузки в память: готовые —
// по индексу `{ createdAt, _id }` с окном, незаконченные — по `{ status, updatedAt }`
// (брошенную неделю назад убирает уборщик, так что набор мал).
import type { Model } from 'mongoose';
import type { RecordingUploadsSummaryDto } from '@xuanxue/shared';
import type { LessonVideoRecord } from './lesson-video.schema';

export async function countRecordingUploads(
  model: Model<LessonVideoRecord>,
  from: Date,
): Promise<RecordingUploadsSummaryDto> {
  const [uploaded, pending] = await Promise.all([
    model.countDocuments({ status: 'ready', createdAt: { $gte: from } }),
    model.countDocuments({ status: 'uploading' }),
  ]);
  return { uploaded, pending };
}
