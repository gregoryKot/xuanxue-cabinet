// Страховочная привязка записи к занятию (ADR-0209). Загрузка с занятием (ADR-0207)
// ставит запись сама на `complete`, но если вкладку закрыли после сборки файла и до
// привязки, видео `ready` лежит без записи в занятии, и через сутки его убрал бы
// уборщик сирот. Шаг тика находит такие видео и привязывает тем же `addRecording`
// (идемпотентно: повтор ничего не добавляет). Идёт в шаге «видео-сироты» ПЕРЕД
// уборщиком (video-orphans-sweep.service.ts), чтобы тот не успел снять файл.
//
// Не трогает свежие: готовое меньше SETTLE_MINUTES назад ещё может быть в руках у
// идущего `complete`. Смотрит назад на сутки от готовности: старше уборщик убрал бы и без
// нас. Смотрим не больше SCAN_LIMIT готовых за сутки (на деле единицы), уже привязанные
// отсеиваем сразу, чтобы они не занимали пачку; привязываем за тик не больше BATCH_LIMIT,
// следующий тик (раз в минуту) доберёт.
//
// Занятия больше нет — снимаем `lessonId` у видео, дальше его убирает обычный уборщик
// по своим правилам (lesson-video-sweep.service.spec.ts: «сирота старше суток»).
// Ссылка записи уже занята в занятии — привязываем без ссылки: файл не пропадает, а
// ошибка не повторяется каждую минуту (запись встала, видео больше не кандидат).
import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { DateTime } from 'luxon';
import { Types, type Model } from 'mongoose';
import { errorMessage, errorStack } from '../common/error-info';
import { LESSON_VIDEO_READY_FILTER } from '../lesson-videos/lesson-video.mapper';
import { LessonVideoRecord } from '../lesson-videos/lesson-video.schema';
import { LessonRecord } from './lesson.schema';
import { LessonsService } from './lessons.service';

const SETTLE_MINUTES = 10;
const LOOKBACK_HOURS = 24;
const SCAN_LIMIT = 500;
const BATCH_LIMIT = 50;

interface ReadyVideo {
  _id: Types.ObjectId;
  lessonId: Types.ObjectId;
  title?: string;
  url?: string;
  holdPost?: boolean;
}

export interface RecordingBindResult {
  bound: number;
  detached: number;
}

@Injectable()
export class RecordingBindSweepService {
  private readonly logger = new Logger(RecordingBindSweepService.name);

  constructor(
    @InjectModel(LessonVideoRecord.name)
    private readonly videoModel: Model<LessonVideoRecord>,
    @InjectModel(LessonRecord.name) private readonly lessonModel: Model<LessonRecord>,
    private readonly lessons: LessonsService,
  ) {}

  async bindReady(now: DateTime): Promise<RecordingBindResult> {
    const videos = await this.videoModel
      .find(
        {
          ...LESSON_VIDEO_READY_FILTER,
          lessonId: { $exists: true },
          completedAt: {
            $gte: now.minus({ hours: LOOKBACK_HOURS }).toJSDate(),
            $lte: now.minus({ minutes: SETTLE_MINUTES }).toJSDate(),
          },
        },
        { lessonId: 1, title: 1, url: 1, holdPost: 1 },
      )
      .sort({ completedAt: 1 })
      .limit(SCAN_LIMIT)
      .lean<ReadyVideo[]>();
    const bound = await this.boundVideoIds(videos);
    const pending = videos.filter(
      (video) => !bound.get(video.lessonId.toString())?.has(video._id.toString()),
    );
    const result = { bound: 0, detached: 0 };
    for (const video of pending.slice(0, BATCH_LIMIT)) {
      const id = video._id.toString();
      const lessonVideos = bound.get(video.lessonId.toString());
      try {
        if (!lessonVideos) {
          await this.detach(video);
          result.detached += 1;
        } else {
          await this.bind(video, now);
          result.bound += 1;
        }
      } catch (err) {
        // Один сбой не роняет тик: остальные видео привязываются, этот — на следующем.
        this.logger.error(
          `не удалось привязать запись ${id} к занятию ${video.lessonId.toString()}: ${errorMessage(err)}`,
          errorStack(err),
        );
      }
    }
    if (result.bound + result.detached > 0) {
      this.logger.log(`recording.bind bound=${result.bound} detached=${result.detached}`);
    }
    return result;
  }

  /** Занятие → id видео, уже стоящих в его записях. Занятия нет в карте — его удалили. */
  private async boundVideoIds(videos: ReadyVideo[]): Promise<Map<string, Set<string>>> {
    const ids = [...new Set(videos.map((video) => video.lessonId.toString()))];
    const lessons = await this.lessonModel
      .find({ _id: { $in: ids } }, { 'recordings.videoId': 1 })
      .lean<{ _id: Types.ObjectId; recordings: { videoId?: string }[] }[]>();
    return new Map(
      lessons.map((lesson) => [
        lesson._id.toString(),
        new Set(lesson.recordings.flatMap(({ videoId }) => (videoId ? [videoId] : []))),
      ]),
    );
  }

  private async detach(video: ReadyVideo): Promise<void> {
    await this.videoModel.updateOne(
      { _id: video._id, lessonId: video.lessonId },
      { $unset: { lessonId: '' } },
    );
  }

  private async bind(video: ReadyVideo, now: DateTime): Promise<void> {
    const videoId = video._id.toString();
    const lessonId = video.lessonId.toString();
    const withUrl = await this.lessons.addRecording(
      lessonId,
      { videoId, title: video.title, url: video.url },
      now,
      { autoPost: !video.holdPost },
    );
    if (withUrl.recordings.some((recording) => recording.videoId === videoId)) return;
    // `addRecording` молчит, когда запись с той же ссылкой уже есть (409 у `complete`).
    // Запись с этой ссылкой уже разослана, второй пост о ней не нужен (ADR-0212).
    await this.lessons.addRecording(lessonId, { videoId, title: video.title }, now, {
      autoPost: false,
    });
    this.logger.warn(`запись ${videoId} привязана без ссылки: ссылка занята в занятии`);
  }
}
