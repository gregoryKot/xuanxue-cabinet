// Запись только файлом в кабинете (ADR-0212): в пост идёт наша ссылка без входа
// `/r/<токен>`. Токен выпускает LessonVideoShareService (ADR-0204), второй логики
// нет. Здесь — можно ли вообще слать такую запись и чем заполнить `{ссылка}`.
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Types } from 'mongoose';
import { publicRecordingPath, type Recording } from '@xuanxue/shared';
import { LessonVideoShareService } from '../lesson-videos/lesson-video-share.service';
import type { StoredRecording } from '../lessons/lesson-recording.subdoc';
import { insertDeliveries } from './broadcast-deliveries.insert';
import { BroadcastModels } from './broadcast-models.provider';

@Injectable()
export class RecordingPublicLinkService {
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

  /** Запись с нашим адресом вместо внешней ссылки. `null` — `PUBLIC_URL` не задан,
   * адрес не собрать, и ссылку зря не открываем. Зовётся, когда уже ясно, что
   * есть куда слать. */
  async withLink(
    lessonId: Types.ObjectId,
    videoId: string,
    recording: Recording,
  ): Promise<Recording | null> {
    const publicUrl = this.config.get<string>('PUBLIC_URL');
    if (!publicUrl) return null;
    const { token } = await this.share.open(videoId, lessonId.toString());
    return { ...recording, url: `${publicUrl}${publicRecordingPath(token)}` };
  }
}
