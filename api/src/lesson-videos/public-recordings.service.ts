// Запись занятия по ссылке без входа (ADR-0204), сторона зрителя. Любой отказ —
// один и тот же 404 (неверный токен, закрытая ссылка, видео не готово или отвязано
// от занятия): причину наружу не называем (SECURITY §3). Токен ищется запросом по
// уникальному индексу — это поиск, а не сравнение секрета с известным значением.
import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { DateTime } from 'luxon';
import type { Model, Types } from 'mongoose';
import {
  PUBLIC_RECORDING_NOT_FOUND_MESSAGE,
  PUBLIC_RECORDING_TOKEN_PATTERN,
  type PublicRecordingDto,
} from '@xuanxue/shared';
import { ClassRecord } from '../classes/class.schema';
import { NotFoundError } from '../common/errors';
import { signedVideoUrl, VIEW_VIDEO } from '../common/video-link';
import { findLessonClassesByIds } from '../lessons/lesson-classes.lookup';
import { LessonRecord } from '../lessons/lesson.schema';
import { FileStoreService } from '../storage/file-store.service';
import { readPoster } from '../video-uploads/video-poster';
import { isLessonVideoReady, type RawLeanLessonVideo } from './lesson-video.mapper';
import { LessonVideoRecord } from './lesson-video.schema';
import { toPublicRecordingDto } from './public-recording.mapper';

interface SharedLesson {
  classId: Types.ObjectId;
  topic: string;
  startsAt: Date;
  recordings: { title: string; videoId?: string }[];
}

interface SharedRecording {
  doc: RawLeanLessonVideo;
  lesson: SharedLesson;
}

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

  /** Подписанная ссылка на файл. Счётчик растёт здесь, на отдаче видео, а не на
   * открытии страницы: так считаются те, кто нажал «играть». Сбой счётчика
   * отдачу не роняет — зритель важнее цифры. */
  async openVideo(token: string, now: DateTime): Promise<string> {
    const { doc } = await this.load(token);
    await this.model
      .updateOne({ _id: doc._id }, { $inc: { shareViews: 1 } })
      .catch((error: unknown) => {
        this.logger.error(
          `Счётчик открытий записи ${doc._id.toString()} не обновлён: ${String(error)}`,
        );
      });
    return signedVideoUrl({ fileStore: this.fileStore, doc, now, options: VIEW_VIDEO });
  }

  /** `null` — у видео нет кадра. */
  async loadPoster(token: string): Promise<Buffer | null> {
    const { doc } = await this.load(token, '+poster');
    return readPoster(doc);
  }

  private async load(token: string, fields?: string): Promise<SharedRecording> {
    if (!PUBLIC_RECORDING_TOKEN_PATTERN.test(token)) {
      throw new NotFoundError(PUBLIC_RECORDING_NOT_FOUND_MESSAGE);
    }
    const doc = await this.model
      .findOne({ shareToken: token }, fields)
      .lean<RawLeanLessonVideo | null>();
    if (!doc || !isLessonVideoReady(doc)) {
      throw new NotFoundError(PUBLIC_RECORDING_NOT_FOUND_MESSAGE);
    }
    const lesson = await this.lessonModel
      .findOne(
        { 'recordings.videoId': doc._id.toString() },
        { classId: 1, topic: 1, startsAt: 1, recordings: 1 },
      )
      .lean<SharedLesson | null>();
    if (!lesson) throw new NotFoundError(PUBLIC_RECORDING_NOT_FOUND_MESSAGE);
    return { doc, lesson };
  }
}
