// Бот сообщает учителю итог загрузки записи (ADR-0210): «встала в занятие» (если грузилась
// дольше двух минут) и «остановилась на N %» (30 минут без новых частей). Каждое — один
// раз на загрузку: отметка `readyNoticeAt`/`stalledNoticeAt` ставится атомарным
// условным апдейтом ДО отправки (claimOnce), поэтому второй тик и второй инстанс при
// деплое отправлять не будут.
//
// Сбой отправки (Telegram недоступен, сеть) снимает отметку: следующий тик повторит,
// пока не кончится окно повторов (сутки, lesson-notice-queries.ts). Блокировка бота
// учителем (403) выключает его канал (ADR-0200): `hasChat` дальше отвечает «нет», и
// повторов нет. Нет бота у учителя или вид «Напоминание про запись» выключен — молча
// пропускаем и НЕ помечаем: подключит бота в течение окна — получит сообщение; а если
// не подключит, документ просто выпадет из окна, лишней записи в базу ради этого нет.
// Один человек без чата за тик проверяется один раз.
import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { DateTime } from 'luxon';
import type { Model, Types } from 'mongoose';
import { claimOnce, releaseClaim } from '../common/claim-once';
import { errorMessage, errorStack } from '../common/error-info';
import { ClassRecord } from '../classes/class.schema';
import { LessonVideoRecord } from '../lesson-videos/lesson-video.schema';
import { LessonRecord } from './lesson.schema';
import {
  recordingUploadLabel,
  uploadPercent,
  type LabelClass,
} from './recording-upload-label';
import {
  findReadyUploads,
  findStalledUploads,
  type UploadNoticeVideo,
} from './recording-upload-notice.queries';
import {
  RECORDING_UPLOAD_NOTIFIER,
  type RecordingUploadNotifier,
} from './recording-upload-notifier';

interface NoticeLesson {
  _id: Types.ObjectId;
  classId: Types.ObjectId;
  startsAt: Date;
  recordings: { videoId?: string }[];
}

type NoticeField = 'readyNoticeAt' | 'stalledNoticeAt';

export interface RecordingUploadNoticeResult {
  notified: number;
}

@Injectable()
export class RecordingUploadNoticeService {
  private readonly logger = new Logger(RecordingUploadNoticeService.name);

  constructor(
    @InjectModel(LessonVideoRecord.name)
    private readonly videoModel: Model<LessonVideoRecord>,
    @InjectModel(LessonRecord.name) private readonly lessonModel: Model<LessonRecord>,
    @InjectModel(ClassRecord.name) private readonly classModel: Model<ClassRecord>,
    @Inject(RECORDING_UPLOAD_NOTIFIER) private readonly notifier: RecordingUploadNotifier,
  ) {}

  async announce(now: DateTime): Promise<RecordingUploadNoticeResult> {
    const noChat = new Set<string>();
    const ready = await this.announceReady(now, noChat);
    const stalled = await this.announceStalled(now, noChat);
    return { notified: ready + stalled };
  }

  private async announceReady(now: DateTime, noChat: Set<string>): Promise<number> {
    const videos = await findReadyUploads(this.videoModel, now);
    const lessons = await this.lessonsOf(videos);
    let notified = 0;
    for (const video of videos) {
      const lesson = lessons.get(video.lessonId.toString());
      // Видео ещё не стоит в записях занятия (страховочная привязка придёт позже) —
      // «встала в занятие» пока неправда.
      if (!lesson?.recordings.some((r) => r.videoId === video._id.toString())) continue;
      const target = await this.targetOf(video, lesson);
      if (!target) continue;
      const startsInFuture = lesson.startsAt > now.toJSDate();
      const sent = await this.deliver(video, 'readyNoticeAt', now, noChat, () =>
        this.notifier.notifyReady(target, startsInFuture),
      );
      if (sent) notified += 1;
    }
    return notified;
  }

  private async announceStalled(now: DateTime, noChat: Set<string>): Promise<number> {
    const videos = await findStalledUploads(this.videoModel, now);
    const lessons = await this.lessonsOf(videos);
    let notified = 0;
    for (const video of videos) {
      const lesson = lessons.get(video.lessonId.toString());
      if (!lesson) continue; // занятие удалили: открывать нечего
      const target = await this.targetOf(video, lesson);
      if (!target) continue;
      const percent = uploadPercent(video.parts.length, video.sizeBytes);
      const sent = await this.deliver(video, 'stalledNoticeAt', now, noChat, () =>
        this.notifier.notifyStalled(target, percent),
      );
      if (sent) notified += 1;
    }
    return notified;
  }

  /** Отметка → отправка → при неудаче отметка снимается. `false` — не отправлено. */
  private async deliver(
    video: UploadNoticeVideo,
    field: NoticeField,
    now: DateTime,
    noChat: Set<string>,
    send: () => Promise<boolean>,
  ): Promise<boolean> {
    const userId = video.createdBy.toString();
    try {
      if (noChat.has(userId)) return false;
      if (!(await this.notifier.hasChat(userId))) {
        noChat.add(userId);
        return false;
      }
    } catch (error) {
      this.logger.error(
        `чат учителя не определён: ${errorMessage(error)}`,
        errorStack(error),
      );
      return false;
    }
    if (!(await claimOnce(this.videoModel, video._id, field, now, true))) return false;
    let sent = false;
    try {
      sent = await send();
    } catch (error) {
      this.logger.error(
        `сообщение о загрузке записи ${video._id.toString()} не отправлено: ${errorMessage(error)}`,
        errorStack(error),
      );
    }
    if (!sent) await this.release(video, field);
    return sent;
  }

  /** Не снялась отметка — сообщение потеряно: громко в лог, тик не роняем. */
  private async release(video: UploadNoticeVideo, field: NoticeField): Promise<void> {
    try {
      await releaseClaim(this.videoModel, video._id, field, true);
    } catch (error) {
      this.logger.error(
        `отметка «${field}» у загрузки ${video._id.toString()} не снята, сообщение не повторится: ${errorMessage(error)}`,
        errorStack(error),
      );
    }
  }

  private async targetOf(video: UploadNoticeVideo, lesson: NoticeLesson) {
    const cls = await this.classModel
      .findOne({ _id: lesson.classId }, { title: 1, groupLabel: 1, tz: 1 })
      .lean<LabelClass | null>();
    if (!cls) return null;
    return {
      userId: video.createdBy.toString(),
      lessonId: lesson._id.toString(),
      label: recordingUploadLabel(cls, lesson.startsAt),
    };
  }

  private async lessonsOf(
    videos: readonly UploadNoticeVideo[],
  ): Promise<Map<string, NoticeLesson>> {
    if (videos.length === 0) return new Map();
    const lessons = await this.lessonModel
      .find(
        { _id: { $in: videos.map((v) => v.lessonId) } },
        { classId: 1, startsAt: 1, 'recordings.videoId': 1 },
      )
      .lean<NoticeLesson[]>();
    return new Map(lessons.map((lesson) => [lesson._id.toString(), lesson]));
  }
}
