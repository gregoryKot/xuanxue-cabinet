// Общая обвязка спеков ссылки на запись (ADR-0204): настоящая Mongo в памяти, три
// модели и два шага — готовое видео и занятие с этим видео в записи.
import { DateTime } from 'luxon';
import { Types, type Model } from 'mongoose';
import { BroadcastRecord, BroadcastSchema } from '../broadcasts/broadcast.schema';
import { ClassRecord, ClassSchema } from '../classes/class.schema';
import { LessonRecord, LessonSchema } from '../lessons/lesson.schema';
import { openMemoryMongo, type MemoryMongo } from '../test-support/mongo-memory';
import { LessonVideoRecord, LessonVideoSchema } from './lesson-video.schema';

export interface LessonVideoDb {
  memory: MemoryMongo;
  model: Model<LessonVideoRecord>;
  lessonModel: Model<LessonRecord>;
  classModel: Model<ClassRecord>;
  broadcastModel: Model<BroadcastRecord>;
  createVideo(status?: 'ready' | 'uploading'): Promise<string>;
  /** Занятие с видео в записи: у каждого вызова свой настоящий класс. */
  attach(videoId: string): Promise<Types.ObjectId>;
  clear(): Promise<void>;
}

export async function openLessonVideoDb(): Promise<LessonVideoDb> {
  const memory = await openMemoryMongo();
  const { connection } = memory;
  const model = connection.model<LessonVideoRecord>(
    LessonVideoRecord.name,
    LessonVideoSchema,
  );
  const lessonModel = connection.model<LessonRecord>(LessonRecord.name, LessonSchema);
  const classModel = connection.model<ClassRecord>(ClassRecord.name, ClassSchema);
  const broadcastModel = connection.model<BroadcastRecord>(
    BroadcastRecord.name,
    BroadcastSchema,
  );
  return {
    memory,
    model,
    lessonModel,
    classModel,
    broadcastModel,
    async createVideo(status = 'ready') {
      const doc = await model.create({
        key: `lesson-videos/${new Types.ObjectId().toString()}`,
        sizeBytes: 10,
        fingerprint: 'f',
        status,
        contentType: 'video/mp4',
      });
      return doc._id.toString();
    },
    async attach(videoId) {
      const cls = await classModel.create({ title: 'Тайцзи', format: 'online' });
      const lesson = await lessonModel.create({
        classId: cls._id,
        startsAt: DateTime.utc(2026, 10, 5, 16).toJSDate(),
        durationMin: 60,
        topic: 'Тема',
        recordings: [{ title: 'Запись', videoId }],
      });
      return lesson._id;
    },
    async clear() {
      await Promise.all([
        model.deleteMany({}),
        lessonModel.deleteMany({}),
        classModel.deleteMany({}),
        broadcastModel.deleteMany({}),
      ]);
    },
  };
}

export type PlaybackCounters = Pick<
  LessonVideoRecord,
  'plays' | 'playFailures' | 'firstFrameMsTotal' | 'firstFrameSamples'
>;

/** Готовое видео с заданной датой загрузки и счётчиками воспроизведения (ADR-0206):
 * `createdAt` в схеме ставит mongoose, поэтому правим мимо него. */
export async function createVideoAt(
  model: Model<LessonVideoRecord>,
  createdAt: Date,
  counters: PlaybackCounters,
): Promise<void> {
  const doc = await model.create({
    key: `lesson-videos/${new Types.ObjectId().toString()}`,
    sizeBytes: 1,
    fingerprint: 'f',
    status: 'ready',
    ...counters,
  });
  await model.collection.updateOne({ _id: doc._id }, { $set: { createdAt } });
}
