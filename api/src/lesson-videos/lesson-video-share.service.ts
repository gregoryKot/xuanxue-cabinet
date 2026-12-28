// Ссылка на запись занятия без входа (ADR-0204), сторона штата: состояние, открыть,
// закрыть. Токен рождается здесь, а не при загрузке: видео становится открытым по
// действию учителя или при рассылке записи только-файлом (ADR-0212), и только на паре
// «видео + занятие». Чтение по токену — public-recordings.service.ts.
import { randomBytes } from 'crypto';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import {
  LESSON_VIDEO_NOT_ATTACHED_MESSAGE,
  LESSON_VIDEO_NOT_FOUND_MESSAGE,
  PUBLIC_RECORDING_TOKEN_BYTES,
  type LessonVideoShareLinkDto,
  type LessonVideoShareStateDto,
} from '@xuanxue/shared';
import { BroadcastRecord } from '../broadcasts/broadcast.schema';
import { findRecordingPostLink } from '../broadcasts/recording-post-link.queries';
import { ConflictError, NotFoundError } from '../common/errors';
import { assertObjectId } from '../common/object-id';
import { LessonRecord } from '../lessons/lesson.schema';
import { findAttachedLesson } from './lesson-video-access';
import {
  LESSON_VIDEO_READY_FILTER,
  type RawLeanLessonVideo,
} from './lesson-video.mapper';
import { LessonVideoRecord } from './lesson-video.schema';

type ShareFields = Pick<
  RawLeanLessonVideo,
  'shareToken' | 'shareLessonId' | 'shareViews'
>;
const SHARE_PROJECTION = { shareToken: 1, shareLessonId: 1, shareViews: 1 };
// Гонка open‖close: между попытками ссылку могли закрыть. Двух повторов хватает,
// дальше — честный 404, а не бесконечный цикл.
const OPEN_ATTEMPTS = 3;

@Injectable()
export class LessonVideoShareService {
  constructor(
    @InjectModel(LessonVideoRecord.name) private readonly model: Model<LessonVideoRecord>,
    @InjectModel(LessonRecord.name) private readonly lessonModel: Model<LessonRecord>,
    @InjectModel(BroadcastRecord.name)
    private readonly broadcastModel: Model<BroadcastRecord>,
  ) {}

  /** Чтение без побочного эффекта: токен или `null`. Токен виден, только пока занятие
   * из `shareLessonId` держит видео: зрителю иначе 404, и штату ссылка тоже «закрыта». */
  async get(id: string): Promise<LessonVideoShareStateDto> {
    const doc = await this.findReady(id);
    if (!doc) throw new NotFoundError(LESSON_VIDEO_NOT_FOUND_MESSAGE);
    const views = doc.shareViews ?? 0;
    if (!doc.shareToken || !doc.shareLessonId) return { token: null, views };
    const lesson = await findAttachedLesson(this.lessonModel, id, doc.shareLessonId);
    if (!lesson) return { token: null, views };
    const posted = await findRecordingPostLink(
      this.broadcastModel,
      doc.shareLessonId,
      id,
      doc.shareToken,
    );
    return {
      token: doc.shareToken,
      views,
      ...(posted === 'current' ? { inChannelPost: true } : {}),
      ...(posted === 'stale' ? { hasStaleChannelPost: true } : {}),
    };
  }

  /** Ссылку открывают со страницы занятия. Токен уже есть и привязан к этому занятию —
   * отдаём его (идемпотентно). Токена нет или он привязан к другому занятию — выпускаем
   * новый, старый умирает. Атомарно: в фильтре зафиксировано прочитанное состояние, и
   * проигравший гонку перечитывает и применяет те же правила. */
  async open(id: string, lessonId: string): Promise<LessonVideoShareLinkDto> {
    assertObjectId(lessonId, LESSON_VIDEO_NOT_ATTACHED_MESSAGE);
    const lessonOid = new Types.ObjectId(lessonId);
    if (!(await this.findReady(id)))
      throw new NotFoundError(LESSON_VIDEO_NOT_FOUND_MESSAGE);
    if (!(await findAttachedLesson(this.lessonModel, id, lessonOid))) {
      throw new ConflictError(LESSON_VIDEO_NOT_ATTACHED_MESSAGE);
    }
    for (let attempt = 0; attempt < OPEN_ATTEMPTS; attempt += 1) {
      const current = await this.findReady(id);
      if (!current) throw new NotFoundError(LESSON_VIDEO_NOT_FOUND_MESSAGE);
      if (current.shareToken && current.shareLessonId?.equals(lessonOid)) {
        return { token: current.shareToken, views: current.shareViews ?? 0 };
      }
      const token = randomBytes(PUBLIC_RECORDING_TOKEN_BYTES).toString('base64url');
      const issued = await this.model
        .findOneAndUpdate(
          {
            _id: id,
            ...LESSON_VIDEO_READY_FILTER,
            shareToken: current.shareToken ?? { $exists: false },
          },
          { $set: { shareToken: token, shareLessonId: lessonOid } },
          { returnDocument: 'after', projection: SHARE_PROJECTION },
        )
        .lean<ShareFields | null>();
      if (!issued?.shareToken) continue;
      // Новый адрес пост не поправит — учителю об этом говорим сразу, не после
      // перезагрузки страницы.
      const posted = await findRecordingPostLink(
        this.broadcastModel,
        lessonOid,
        id,
        token,
      );
      return {
        token,
        views: issued.shareViews ?? 0,
        ...(posted === 'stale' ? { hasStaleChannelPost: true } : {}),
      };
    }
    throw new NotFoundError(LESSON_VIDEO_NOT_FOUND_MESSAGE);
  }

  /** Закрыть ссылку: токен и занятие снимаются, счётчик остаётся. Следующий `open`
   * выдаст другой токен, старый не оживёт. Повторное закрытие — не ошибка. */
  async close(id: string): Promise<void> {
    assertObjectId(id, LESSON_VIDEO_NOT_FOUND_MESSAGE);
    const result = await this.model.updateOne(
      { _id: id },
      { $unset: { shareToken: 1, shareLessonId: 1 } },
    );
    if (result.matchedCount === 0)
      throw new NotFoundError(LESSON_VIDEO_NOT_FOUND_MESSAGE);
  }

  private async findReady(id: string): Promise<ShareFields | null> {
    assertObjectId(id, LESSON_VIDEO_NOT_FOUND_MESSAGE);
    return this.model
      .findOne({ _id: id, ...LESSON_VIDEO_READY_FILTER }, SHARE_PROJECTION)
      .lean<ShareFields | null>();
  }
}
