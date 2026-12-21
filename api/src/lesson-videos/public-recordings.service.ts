// Запись занятия по ссылке без входа (ADR-0204), сторона зрителя. Правило доступа —
// loadSharedLessonVideo (lesson-video-access.ts): любой отказ один и тот же 404.
import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { DateTime } from 'luxon';
import type { Model } from 'mongoose';
import {
  PUBLIC_RECORDING_NOT_FOUND_MESSAGE,
  type PublicRecordingDto,
} from '@xuanxue/shared';
import { ClassRecord } from '../classes/class.schema';
import { NotFoundError } from '../common/errors';
import { signedVideoUrl, type VideoUrlOptions } from '../common/video-link';
import { findLessonClassesByIds } from '../lessons/lesson-classes.lookup';
import { LessonRecord } from '../lessons/lesson.schema';
import { FileStoreService } from '../storage/file-store.service';
import { readPoster } from '../video-uploads/video-poster';
import { loadSharedLessonVideo } from './lesson-video-access';
import { LessonVideoRecord } from './lesson-video.schema';
import { toPublicRecordingDto } from './public-recording.mapper';

@Injectable()
export class PublicRecordingsService {
  private readonly logger = new Logger(PublicRecordingsService.name);

  constructor(
    @InjectModel(LessonVideoRecord.name) private readonly model: Model<LessonVideoRecord>,
    @InjectModel(LessonRecord.name) private readonly lessonModel: Model<LessonRecord>,
    @InjectModel(ClassRecord.name) private readonly classModel: Model<ClassRecord>,
    private readonly fileStore: FileStoreService,
  ) {}

  async get(token: string): Promise<PublicRecordingDto> {
    const { doc, lesson } = await this.load(token);
    const id = doc._id.toString();
    const cls = (await findLessonClassesByIds(this.classModel, [lesson.classId])).get(
      lesson.classId.toString(),
    );
    if (!cls) {
      // Класс у даты удалить нельзя, пока она на него ссылается: рассинхрон данных.
      this.logger.error(`Публичная запись ${id}: у занятия нет класса`);
      throw new NotFoundError(PUBLIC_RECORDING_NOT_FOUND_MESSAGE);
    }
    // Кадр с `select: false` не тянем: достаточно знать, что он есть.
    const hasPoster =
      (await this.model.exists({ _id: doc._id, poster: { $exists: true } })) !== null;
    return toPublicRecordingDto({
      title: lesson.recordings.find((r) => r.videoId === id)?.title ?? '',
      className: cls.title,
      topic: lesson.topic,
      startsAt: lesson.startsAt,
      hasPoster,
    });
  }

  async signedUrl(
    token: string,
    now: DateTime,
    options: VideoUrlOptions,
  ): Promise<string> {
    const { doc } = await this.load(token);
    return signedVideoUrl({ fileStore: this.fileStore, doc, now, options });
  }

  /** `null` — у видео нет кадра. */
  async loadPoster(token: string): Promise<Buffer | null> {
    const { doc } = await this.load(token, '+poster');
    return readPoster(doc);
  }

  /** Запуск просмотра: страница шлёт его один раз на первое событие playing. Сбой
   * счётчика зрителю не показываем — цифра не стоит сорванного просмотра; в лог. */
  async countView(token: string): Promise<void> {
    const { doc } = await this.load(token);
    await this.model
      .updateOne({ _id: doc._id }, { $inc: { shareViews: 1 } })
      .catch((error: unknown) => {
        this.logger.error(
          `Счётчик просмотров записи ${doc._id.toString()} не обновлён: ${String(error)}`,
        );
      });
  }

  private load(token: string, fields?: string) {
    return loadSharedLessonVideo(
      { model: this.model, lessonModel: this.lessonModel },
      token,
      fields,
    );
  }
}
