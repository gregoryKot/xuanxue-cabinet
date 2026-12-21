// Счётчики воспроизведения записей занятий (ADR-0206): вошедший с правом смотреть
// видео и зритель по ссылке сообщают «запись пошла» / «не открылась». Права — те же,
// что у просмотра (loadAccessibleLessonVideo / loadSharedLessonVideo): нет права —
// тот же 404. Сбой самого счётчика зрителю не показываем (цифра не стоит сорванного
// просмотра) — только в лог.
import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, Types } from 'mongoose';
import {
  toVideoPlaybackEvent,
  type VideoPlaybackEvent,
  type VideoPlaybackReport,
} from '@xuanxue/shared';
import { InvalidInputError } from '../common/errors';
import { LessonRecord } from '../lessons/lesson.schema';
import type { UserLean } from '../users/users.service';
import { loadAccessibleLessonVideo, loadSharedLessonVideo } from './lesson-video-access';
import { incrementPlayback } from './lesson-video-playback.queries';
import { LessonVideoRecord } from './lesson-video.schema';

// DTO уже требует время у «запись пошла»; проверка — на случай вызова мимо HTTP.
function toEvent(report: VideoPlaybackReport): VideoPlaybackEvent {
  const event = toVideoPlaybackEvent(report);
  if (!event) throw new InvalidInputError('Не хватает времени до первого кадра.');
  return event;
}

@Injectable()
export class LessonVideoPlaybackService {
  private readonly logger = new Logger(LessonVideoPlaybackService.name);

  constructor(
    @InjectModel(LessonVideoRecord.name) private readonly model: Model<LessonVideoRecord>,
    @InjectModel(LessonRecord.name) private readonly lessonModel: Model<LessonRecord>,
  ) {}

  async recordForUser(
    id: string,
    user: UserLean,
    report: VideoPlaybackReport,
  ): Promise<void> {
    const { model, lessonModel } = this;
    const event = toEvent(report);
    const doc = await loadAccessibleLessonVideo({ model, lessonModel }, id, user);
    await this.record(doc._id, event);
  }

  async recordForToken(token: string, report: VideoPlaybackReport): Promise<void> {
    const { model, lessonModel } = this;
    const event = toEvent(report);
    const { doc } = await loadSharedLessonVideo({ model, lessonModel }, token);
    await this.record(doc._id, event);
  }

  private async record(id: Types.ObjectId, event: VideoPlaybackEvent): Promise<void> {
    await incrementPlayback(this.model, id, event).catch((error: unknown) => {
      this.logger.error(
        `Счётчик воспроизведения записи ${id.toString()} не обновлён: ${String(error)}`,
      );
    });
  }
}
