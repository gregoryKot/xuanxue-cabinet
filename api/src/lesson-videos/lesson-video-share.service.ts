// Ссылка на запись занятия без входа (ADR-0204), сторона штата: открыть и закрыть.
// Токен рождается здесь, а не при загрузке: видео становится открытым только
// осознанным действием учителя. Чтение по токену — public-recordings.service.ts.
import { randomBytes } from 'crypto';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import {
  LESSON_VIDEO_NOT_FOUND_MESSAGE,
  PUBLIC_RECORDING_TOKEN_BYTES,
  type LessonVideoShareLinkDto,
} from '@xuanxue/shared';
import { NotFoundError } from '../common/errors';
import { assertObjectId } from '../common/object-id';
import { isLessonVideoReady, type RawLeanLessonVideo } from './lesson-video.mapper';
import { LessonVideoRecord } from './lesson-video.schema';

type ShareFields = Pick<RawLeanLessonVideo, 'status' | 'shareToken' | 'shareViews'>;
const SHARE_PROJECTION = { status: 1, shareToken: 1, shareViews: 1 };

@Injectable()
export class LessonVideoShareService {
  constructor(
    @InjectModel(LessonVideoRecord.name) private readonly model: Model<LessonVideoRecord>,
  ) {}

  /** Идемпотентно: есть токен — отдаём его, нет — создаём. Условие «токена ещё нет»
   * стоит в самом обновлении, а ответ читается заново: два одновременных запроса
   * получают один и тот же токен, а не два. */
  async open(id: string): Promise<LessonVideoShareLinkDto> {
    const current = await this.load(id);
    if (!current.shareToken) {
      const token = randomBytes(PUBLIC_RECORDING_TOKEN_BYTES).toString('base64url');
      await this.model.updateOne(
        { _id: id, shareToken: { $exists: false } },
        { $set: { shareToken: token } },
      );
    }
    const fresh = await this.load(id);
    if (!fresh.shareToken) throw new NotFoundError(LESSON_VIDEO_NOT_FOUND_MESSAGE);
    return { token: fresh.shareToken, views: fresh.shareViews ?? 0 };
  }

  /** Закрыть ссылку: токен снимается, счётчик остаётся. Следующий `open` выдаст
   * другой токен, старый не оживёт. Повторное закрытие — не ошибка. */
  async close(id: string): Promise<void> {
    assertObjectId(id, LESSON_VIDEO_NOT_FOUND_MESSAGE);
    const result = await this.model.updateOne({ _id: id }, { $unset: { shareToken: 1 } });
    if (result.matchedCount === 0)
      throw new NotFoundError(LESSON_VIDEO_NOT_FOUND_MESSAGE);
  }

  /** Только готовое видео: недогруженному ссылку не выдаём (тот же 404, что у
   * раздачи по id). */
  private async load(id: string): Promise<ShareFields> {
    assertObjectId(id, LESSON_VIDEO_NOT_FOUND_MESSAGE);
    const doc = await this.model
      .findById(id, SHARE_PROJECTION)
      .lean<ShareFields | null>();
    if (!doc || !isLessonVideoReady(doc)) {
      throw new NotFoundError(LESSON_VIDEO_NOT_FOUND_MESSAGE);
    }
    return doc;
  }
}
