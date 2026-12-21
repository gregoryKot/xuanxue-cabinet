// Незаконченные загрузки записи (ADR-0209): список своих и отмена. Загрузка принадлежит
// тому, кто её начал (`createdBy`): чужая и несуществующая отвечают одинаково — 404
// (SECURITY §3). Готовую запись отсюда не удалить (удаления готовой записи пока нет). Отмена идёт общим кодом сброса загрузки (video-uploads/), второй реализации
// прерывания multipart нет.
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { DateTime } from 'luxon';
import { Types, type Model } from 'mongoose';
import {
  LESSON_VIDEO_NOT_FOUND_MESSAGE,
  LIST_LIMIT_DEFAULT,
  type ListRecordingUploadsQuery,
  type PendingRecordingUploadDto,
} from '@xuanxue/shared';
import { NotFoundError } from '../common/errors';
import { assertObjectId } from '../common/object-id';
import { VideoUploadsService } from '../video-uploads/video-uploads.service';
import {
  toPendingRecordingUploadDto,
  type RawLeanPendingUpload,
} from './lesson-video-pending.mapper';
import { LessonVideoRecord } from './lesson-video.schema';

// Загрузка, у которой R2 уже собрал файл (`r2CompletedAt`), идёт к `ready`: отменять её
// посреди `complete` значило бы убрать объект из-под сборки. Такой нет ни в списке, ни
// в отмене (404, как у готовой): через секунды она станет готовой записью.
const OWN_PENDING = { status: 'uploading' as const, r2CompletedAt: { $exists: false } };

@Injectable()
export class LessonVideoPendingService {
  constructor(
    @InjectModel(LessonVideoRecord.name) private readonly model: Model<LessonVideoRecord>,
    private readonly uploads: VideoUploadsService,
  ) {}

  async list(
    userId: string,
    query: ListRecordingUploadsQuery,
  ): Promise<PendingRecordingUploadDto[]> {
    // `lessonId` проверен DTO (IsMongoId); без него — любая загрузка с занятием.
    const lessonId = query.lessonId
      ? new Types.ObjectId(query.lessonId)
      : { $exists: true };
    const docs = await this.model
      .find({ createdBy: new Types.ObjectId(userId), ...OWN_PENDING, lessonId })
      .sort({ updatedAt: -1, _id: -1 })
      .limit(query.limit ?? LIST_LIMIT_DEFAULT)
      .lean<RawLeanPendingUpload[]>();
    return docs.map(toPendingRecordingUploadDto);
  }

  async cancel(id: string, userId: string, now: DateTime): Promise<void> {
    assertObjectId(id, LESSON_VIDEO_NOT_FOUND_MESSAGE);
    // Забираем документ одним атомарным действием: идущий рядом `complete` либо успел
    // собрать файл (тогда фильтр не совпадёт, 404), либо уже не найдёт загрузку. Только
    // потом трогаем R2 — ключ с начала загрузки лежит в журнале сирот, сбой не утечёт.
    const doc = await this.model
      .findOneAndDelete({
        _id: id,
        createdBy: new Types.ObjectId(userId),
        lessonId: { $exists: true },
        ...OWN_PENDING,
      })
      .lean<RawLeanPendingUpload | null>();
    if (!doc) throw new NotFoundError(LESSON_VIDEO_NOT_FOUND_MESSAGE);
    await this.uploads.releaseStorage(doc, now);
  }
}
