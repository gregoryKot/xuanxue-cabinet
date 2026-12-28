// Загрузка записи, привязанная к занятию с первого запроса (ADR-0207). Файл и части —
// ядро lesson-videos/ (ADR-0165, ADR-0180); здесь только то, что про занятие: старт
// проверяет, что занятие есть, а завершение ставит запись в него существующим
// `addRecording`. Оба шага повторяемы: повтор `complete` отдаёт то же занятие, а
// второй записи `addRecording` не добавляет ($nor по videoId).
// Живёт в LessonsModule, а не в LessonVideosModule: LessonsModule уже импортирует
// LessonVideosModule (проверка videoId), обратная зависимость замкнула бы цикл.
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { DateTime } from 'luxon';
import type { Model } from 'mongoose';
import type {
  CompleteVideoUploadInput,
  LessonDto,
  StartRecordingUploadInput,
  VideoUploadDto,
} from '@xuanxue/shared';
import { ConflictError, NotFoundError } from '../common/errors';
import { LessonVideoUploadsService } from '../lesson-videos/lesson-video-uploads.service';
import { LessonRecord } from './lesson.schema';
import { LESSON_NOT_FOUND, assertLessonId } from './lessons.queries';
import { LessonsService } from './lessons.service';

/** Запись с этой ссылкой уже лежит в занятии: `addRecording` по url ничего не добавил.
 * Файл не теряется: страховочная привязка (ADR-0209) поставит его без ссылки. */
export const RECORDING_URL_TAKEN_MESSAGE =
  'В занятии уже есть запись с этой ссылкой. Файл загружен и сам встанет в занятие без ссылки через несколько минут, загружать его заново не нужно.';

@Injectable()
export class LessonRecordingUploadsService {
  constructor(
    @InjectModel(LessonRecord.name) private readonly lessonModel: Model<LessonRecord>,
    private readonly uploads: LessonVideoUploadsService,
    private readonly lessons: LessonsService,
  ) {}

  async start(
    userId: string,
    input: StartRecordingUploadInput,
    now: DateTime,
  ): Promise<VideoUploadDto> {
    const { lessonId, title, url, holdPost, sizeBytes, fingerprint } = input;
    assertLessonId(lessonId);
    if (!(await this.lessonModel.exists({ _id: lessonId }))) {
      throw new NotFoundError(LESSON_NOT_FOUND);
    }
    return this.uploads.start(userId, { sizeBytes, fingerprint }, now, {
      lessonId,
      title,
      url,
      holdPost,
    });
  }

  async complete(
    videoId: string,
    userId: string,
    body: CompleteVideoUploadInput,
    now: DateTime,
  ): Promise<LessonDto> {
    const { lessonId, title, url, holdPost } = await this.uploads.completeForLesson(
      videoId,
      userId,
      now,
      body.poster,
      body.codec,
    );
    const lesson = await this.lessons.addRecording(
      lessonId,
      { videoId, title, url },
      now,
      { autoPost: !holdPost },
    );
    // `addRecording` молчит, если запись с той же ссылкой уже есть: без проверки клиент
    // увидел бы успех, а видео осталось бы сиротой и ушло к уборщику.
    if (!lesson.recordings.some((recording) => recording.videoId === videoId)) {
      throw new ConflictError(RECORDING_URL_TAKEN_MESSAGE);
    }
    return lesson;
  }
}
