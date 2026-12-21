// GET /lessons/recording-summary (docs/PLAN.md §14 слой 3.5, CLAUDE.md
// «Продуктовая фича = число в своём разделе», ADR-0025) — за
// RECORDING_SUMMARY_PERIOD_DAYS дней сколько занятий прошло и у скольких из
// них есть запись; плюс запуски записей, загруженных за этот срок (ADR-0206), и число загрузок
// файлом (ADR-0209).
// Отдельный сервис, не метод LessonsService (151 строка, CLAUDE.md «Храповики» —
// check-file-size-ratchet.mjs считает каждый файл).
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { DateTime } from 'luxon';
import type { Model } from 'mongoose';
import {
  RECORDING_SUMMARY_PERIOD_DAYS,
  type LessonRecordingSummaryDto,
} from '@xuanxue/shared';
import { countRecordingUploads } from '../lesson-videos/lesson-video-uploads-summary.queries';
import { sumPlayback } from '../lesson-videos/lesson-video-playback.queries';
import { LessonVideoRecord } from '../lesson-videos/lesson-video.schema';
import { LessonRecord } from './lesson.schema';
import {
  countLessonsPast,
  countLessonsWithRecording,
} from './lesson-recording-summary.queries';

@Injectable()
export class LessonRecordingSummaryService {
  constructor(
    @InjectModel(LessonRecord.name) private readonly model: Model<LessonRecord>,
    @InjectModel(LessonVideoRecord.name)
    private readonly videoModel: Model<LessonVideoRecord>,
  ) {}

  async get(now: DateTime): Promise<LessonRecordingSummaryDto> {
    const from = now.minus({ days: RECORDING_SUMMARY_PERIOD_DAYS }).toJSDate();
    const to = now.toJSDate();
    const [lessonsPast, lessonsWithRecording, playback, uploads] = await Promise.all([
      countLessonsPast(this.model, from, to),
      countLessonsWithRecording(this.model, from, to),
      sumPlayback(this.videoModel, from),
      countRecordingUploads(this.videoModel, from),
    ]);
    return {
      periodDays: RECORDING_SUMMARY_PERIOD_DAYS,
      lessonsPast,
      lessonsWithRecording,
      playback,
      uploads,
    };
  }
}
