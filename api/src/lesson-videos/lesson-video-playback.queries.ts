// Запросы к счётчикам воспроизведения записей (ADR-0205). Чистые функции с моделью
// параметром — как lesson-recording-summary.queries.ts.
import type { Model, Types } from 'mongoose';
import type { VideoPlaybackEvent, VideoPlaybackSummaryDto } from '@xuanxue/shared';
import type { LessonVideoRecord } from './lesson-video.schema';

/** Атомарно прибавляет одно событие. Никаких людей: только четыре числа на записи. */
export function incrementPlayback(
  model: Model<LessonVideoRecord>,
  id: Types.ObjectId,
  event: VideoPlaybackEvent,
): Promise<unknown> {
  const inc =
    event.kind === 'failed'
      ? { playFailures: 1 }
      : { plays: 1, firstFrameMsTotal: event.firstFrameMs, firstFrameSamples: 1 };
  return model.updateOne({ _id: id }, { $inc: inc }).exec();
}

/** Суммы по записям, загруженным с `from`. Одна группа без ключа: ответ — один
 * документ, не список; окно по `createdAt` идёт по индексу. */
export async function sumPlayback(
  model: Model<LessonVideoRecord>,
  from: Date,
): Promise<VideoPlaybackSummaryDto> {
  const [sums] = await model.aggregate<VideoPlaybackSummaryDto>([
    { $match: { createdAt: { $gte: from } } },
    {
      $group: {
        _id: null,
        plays: { $sum: '$plays' },
        playFailures: { $sum: '$playFailures' },
        firstFrameMsTotal: { $sum: '$firstFrameMsTotal' },
        firstFrameSamples: { $sum: '$firstFrameSamples' },
      },
    },
    { $project: { _id: 0 } },
  ]);
  return (
    sums ?? { plays: 0, playFailures: 0, firstFrameMsTotal: 0, firstFrameSamples: 0 }
  );
}
