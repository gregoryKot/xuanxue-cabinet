// Запись только файлом в кабинете (ADR-0212): в пост идёт наша ссылка без входа
// `/r/<токен>`. Токен выпускает LessonVideoShareService (ADR-0204), второй логики
// нет. Здесь — можно ли вообще слать такую запись и чем заполнить `{ссылка}`.
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Types } from 'mongoose';
import { publicRecordingPath, type Recording } from '@xuanxue/shared';
import { errorMessage, errorStack } from '../common/error-info';
import { LessonVideoShareService } from '../lesson-videos/lesson-video-share.service';
import type { StoredRecording } from '../lessons/lesson-recording.subdoc';
import { insertDeliveries } from './broadcast-deliveries.insert';
import { BroadcastModels } from './broadcast-models.provider';

@Injectable()
export class RecordingPublicLinkService {
  private readonly logger = new Logger(RecordingPublicLinkService.name);

  constructor(
    private readonly models: BroadcastModels,
    private readonly share: LessonVideoShareService,
    private readonly config: ConfigService,
  ) {}

  /** `true` — новую рассылку не заводим и ссылку не открываем. Без отметки
   * `autoPost` запись добавлена до ADR-0212 или оставлена без поста нарочно:
   * повторный вызов не должен присылать в канал старое занятие. Рассылка уже
   * есть — только достраиваем доставки: учитель мог закрыть доступ, повтор не
   * вправе открыть его заново. */
  async isSettled(lessonId: Types.ObjectId, videoId: string): Promise<boolean> {
    const lesson = await this.models.lessonModel
      .findById(lessonId, { recordings: 1 })
      .lean<{ recordings: StoredRecording[] } | null>();
    if (!lesson?.recordings.some((r) => r.videoId === videoId && r.autoPost)) return true;
    const existing = await this.models.broadcastModel
      .findOne({ lessonId, recordingKey: videoId }, { status: 1, channelIds: 1 })
      .lean<{
        _id: Types.ObjectId;
        status: string;
        channelIds: Types.ObjectId[];
      } | null>();
    if (!existing) return false;
    if (existing.status !== 'cancelled') {
      await insertDeliveries(
        this.models.deliveryModel,
        existing._id,
        existing.channelIds,
      );
    }
    return true;
  }

  /** Открыть ссылку без входа и отдать `publish` запись с нашим адресом вместо внешней
   * ссылки. `false` — `PUBLIC_URL` не задан, адрес не собрать, и ссылку зря не
   * открываем. Зовётся, когда уже ясно, что есть куда слать. */
  async publishWithLink(
    lessonId: Types.ObjectId,
    videoId: string,
    recording: Recording,
    publish: (posted: Recording) => Promise<void>,
  ): Promise<boolean> {
    const publicUrl = this.config.get<string>('PUBLIC_URL');
    if (!publicUrl) return false;
    const before = (await this.share.get(videoId)).token;
    const { token } = await this.share.open(videoId, lessonId.toString());
    try {
      await publish({
        ...recording,
        url: `${publicUrl}${publicRecordingPath(token)}`,
      });
    } catch (err) {
      // Открытую учителем раньше не трогаем: закрываем только свою.
      if (token !== before) await this.closeUnposted(lessonId, videoId);
      throw err;
    }
    return true;
  }

  /** Пост не создался — открытый доступ без действия учителя не оставляем. Рассылка
   * успела встать (упали доставки) — ссылка в ней нужна, повтор их достроит. Свой сбой
   * только логируем: вызывающему важна исходная причина. */
  private async closeUnposted(lessonId: Types.ObjectId, videoId: string): Promise<void> {
    try {
      const post = await this.models.broadcastModel.exists({
        lessonId,
        recordingKey: videoId,
        status: { $ne: 'cancelled' },
      });
      if (!post) await this.share.close(videoId);
    } catch (err) {
      this.logger.error(
        `ссылка записи занятия ${lessonId.toString()} осталась открытой: ${errorMessage(err)}`,
        errorStack(err),
      );
    }
  }
}
