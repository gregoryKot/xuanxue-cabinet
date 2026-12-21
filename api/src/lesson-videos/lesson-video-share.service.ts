// Ссылка на запись занятия без входа (ADR-0204), сторона штата: состояние, открыть,
// закрыть. Токен рождается здесь, а не при загрузке: видео становится открытым только
// осознанным действием учителя, и только на паре «видео + занятие». Чтение по токену —
// public-recordings.service.ts.
import { randomBytes } from 'crypto';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import {
  LESSON_VIDEO_NOT_ATTACHED_MESSAGE,
  LESSON_VIDEO_NOT_FOUND_MESSAGE,
  PUBLIC_RECORDING_TOKEN_BYTES,
  type LessonVideoShareLinkDto,
  type LessonVideoShareStateDto,
} from '@xuanxue/shared';
import { ConflictError, NotFoundError } from '../common/errors';
import { assertObjectId } from '../common/object-id';
import { LessonRecord } from '../lessons/lesson.schema';
import { findAttachedLesson } from './lesson-video-access';
import {
  LESSON_VIDEO_READY_FILTER,
  type RawLeanLessonVideo,
} from './lesson-video.mapper';
import { LessonVideoRecord } from './lesson-video.schema';

type ShareFields = Pick<RawLeanLessonVideo, 'shareToken' | 'shareViews'>;
const SHARE_PROJECTION = { shareToken: 1, shareViews: 1 };
// Гонка open‖close: между попытками ссылку могли закрыть. Двух повторов хватает,
// дальше — честный 404, а не бесконечный цикл.
const OPEN_ATTEMPTS = 3;

@Injectable()
export class LessonVideoShareService {
  constructor(
    @InjectModel(LessonVideoRecord.name) private readonly model: Model<LessonVideoRecord>,
    @InjectModel(LessonRecord.name) private readonly lessonModel: Model<LessonRecord>,
  ) {}

  /** Чтение без побочного эффекта: токен или `null`. */
  async get(id: string): Promise<LessonVideoShareStateDto> {
    const doc = await this.findReady(id);
    if (!doc) throw new NotFoundError(LESSON_VIDEO_NOT_FOUND_MESSAGE);
    return { token: doc.shareToken ?? null, views: doc.shareViews ?? 0 };
  }

  /** Идемпотентно: есть токен — отдаём его, нет — создаём одной атомарной операцией
   * с условием «токена ещё нет». Проигравший гонку читает токен победителя. */
  async open(id: string): Promise<LessonVideoShareLinkDto> {
    if (!(await this.findReady(id)))
      throw new NotFoundError(LESSON_VIDEO_NOT_FOUND_MESSAGE);
    const lesson = await findAttachedLesson(this.lessonModel, id);
    if (!lesson) throw new ConflictError(LESSON_VIDEO_NOT_ATTACHED_MESSAGE);
    for (let attempt = 0; attempt < OPEN_ATTEMPTS; attempt += 1) {
      const token = randomBytes(PUBLIC_RECORDING_TOKEN_BYTES).toString('base64url');
      const created = await this.model
        .findOneAndUpdate(
          { _id: id, ...LESSON_VIDEO_READY_FILTER, shareToken: { $exists: false } },
          { $set: { shareToken: token, shareLessonId: lesson._id } },
          { returnDocument: 'after', projection: SHARE_PROJECTION },
        )
        .lean<ShareFields | null>();
      const doc = created ?? (await this.findReady(id));
      if (!doc) throw new NotFoundError(LESSON_VIDEO_NOT_FOUND_MESSAGE);
      if (doc.shareToken) return { token: doc.shareToken, views: doc.shareViews ?? 0 };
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
