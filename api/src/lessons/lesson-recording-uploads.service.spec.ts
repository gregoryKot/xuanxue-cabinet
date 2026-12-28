// Загрузка записи в занятие: существование занятия проверяется настоящим запросом к
// Mongo (mongodb-memory-server), соседние сервисы — заглушки с jest.fn(): их механику
// держат свои spec (lesson-video-uploads, lessons.recording). Здесь — что про склейку:
// 404 до старта, передача привязки, и 409, когда `addRecording` промолчал (ADR-0207).
import { DateTime } from 'luxon';
import { Types, type Connection, type Model } from 'mongoose';
import type { LessonDto, VideoUploadDto } from '@xuanxue/shared';
import { ConflictError, NotFoundError } from '../common/errors';
import type { LessonVideoUploadsService } from '../lesson-videos/lesson-video-uploads.service';
import { openMemoryMongo, type MemoryMongo } from '../test-support/mongo-memory';
import { LessonRecord, LessonSchema } from './lesson.schema';
import {
  LessonRecordingUploadsService,
  RECORDING_URL_TAKEN_MESSAGE,
} from './lesson-recording-uploads.service';
import type { LessonsService } from './lessons.service';

const NOW = DateTime.utc(2026, 10, 10, 10, 0, 0);
const TEACHER = new Types.ObjectId().toString();
const VIDEO_ID = new Types.ObjectId().toString();

describe('LessonRecordingUploadsService', () => {
  let memory: MemoryMongo;
  let connection: Connection;
  let lessonModel: Model<LessonRecord>;
  let uploads: { start: jest.Mock; completeForLesson: jest.Mock };
  let lessons: { addRecording: jest.Mock };
  let service: LessonRecordingUploadsService;

  beforeAll(async () => {
    memory = await openMemoryMongo();
    connection = memory.connection;
    lessonModel = connection.model<LessonRecord>(LessonRecord.name, LessonSchema);
  }, 60_000);

  afterAll(async () => {
    await memory.stop();
  });

  beforeEach(() => {
    uploads = { start: jest.fn(), completeForLesson: jest.fn() };
    lessons = { addRecording: jest.fn() };
    service = new LessonRecordingUploadsService(
      lessonModel,
      uploads as unknown as LessonVideoUploadsService,
      lessons as unknown as LessonsService,
    );
  });

  afterEach(async () => {
    await lessonModel.deleteMany({});
  });

  async function createLesson(): Promise<string> {
    const lesson = await lessonModel.create({
      classId: new Types.ObjectId(),
      startsAt: NOW.toJSDate(),
      durationMin: 60,
    });
    return lesson.id;
  }

  describe('start', () => {
    const base = { sizeBytes: 20, fingerprint: 'fp-1' };

    it('занятия нет — 404, загрузка не заводится', async () => {
      const lessonId = new Types.ObjectId().toString();

      await expect(service.start(TEACHER, { lessonId, ...base }, NOW)).rejects.toThrow(
        NotFoundError,
      );
      expect(uploads.start).not.toHaveBeenCalled();
    });

    it('кривой id занятия — 404 без запроса к загрузкам', async () => {
      await expect(
        service.start(TEACHER, { lessonId: 'не-id', ...base }, NOW),
      ).rejects.toThrow(NotFoundError);
      expect(uploads.start).not.toHaveBeenCalled();
    });

    it('занятие есть — загрузка стартует с привязкой к нему', async () => {
      const lessonId = await createLesson();
      const dto = { id: 'upload-1' } as unknown as VideoUploadDto;
      uploads.start.mockResolvedValue(dto);

      const result = await service.start(
        TEACHER,
        { lessonId, title: 'Запись', url: 'https://example.com/a', ...base },
        NOW,
      );

      expect(result).toBe(dto);
      expect(uploads.start).toHaveBeenCalledWith(TEACHER, base, NOW, {
        lessonId,
        title: 'Запись',
        url: 'https://example.com/a',
      });
    });
  });

  describe('complete', () => {
    const binding = { lessonId: 'lesson-1', title: 'Запись', url: undefined };

    beforeEach(() => {
      uploads.completeForLesson.mockResolvedValue(binding);
    });

    it('запись встала в занятие — отдаёт занятие', async () => {
      const lesson = { recordings: [{ videoId: VIDEO_ID }] } as unknown as LessonDto;
      lessons.addRecording.mockResolvedValue(lesson);

      const result = await service.complete(
        VIDEO_ID,
        TEACHER,
        { poster: 'p', codec: 'avc' },
        NOW,
      );

      expect(result).toBe(lesson);
      expect(uploads.completeForLesson).toHaveBeenCalledWith(
        VIDEO_ID,
        TEACHER,
        NOW,
        'p',
        'avc',
      );
      expect(lessons.addRecording).toHaveBeenCalledWith(
        'lesson-1',
        { videoId: VIDEO_ID, title: 'Запись', url: undefined },
        NOW,
        { autoPost: true },
      );
    });

    it('ссылка была вписана с ошибкой — запись встаёт без поста в каналы', async () => {
      uploads.completeForLesson.mockResolvedValue({ ...binding, holdPost: true });
      lessons.addRecording.mockResolvedValue({ recordings: [{ videoId: VIDEO_ID }] });

      await service.complete(VIDEO_ID, TEACHER, {}, NOW);

      expect(lessons.addRecording).toHaveBeenCalledWith(
        'lesson-1',
        expect.anything(),
        NOW,
        { autoPost: false },
      );
    });

    it('запись с такой ссылкой уже есть — 409 с понятным текстом, не молчаливый успех', async () => {
      lessons.addRecording.mockResolvedValue({
        recordings: [{ videoId: new Types.ObjectId().toString() }],
      });

      const attempt = service.complete(VIDEO_ID, TEACHER, {}, NOW);

      await expect(attempt).rejects.toThrow(ConflictError);
      await expect(attempt).rejects.toThrow(RECORDING_URL_TAKEN_MESSAGE);
    });
  });
});
