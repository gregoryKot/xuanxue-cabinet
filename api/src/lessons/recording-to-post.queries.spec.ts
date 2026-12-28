// Против настоящей Mongo: что из добавленного реально встало в занятие (ADR-0212).
import { Types, type Model } from 'mongoose';
import { openMemoryMongo, type MemoryMongo } from '../test-support/mongo-memory';
import { LessonRecord, LessonSchema } from './lesson.schema';
import { findRecordingToPost } from './recording-to-post.queries';

describe('findRecordingToPost', () => {
  let memory: MemoryMongo;
  let lessonModel: Model<LessonRecord>;
  const URL_TAKEN = 'https://youtu.be/abc';

  beforeAll(async () => {
    memory = await openMemoryMongo();
    lessonModel = memory.connection.model<LessonRecord>(LessonRecord.name, LessonSchema);
  }, 60_000);

  afterAll(async () => {
    await memory.stop();
  });

  const lessonWith = async (recordings: object[]) => {
    const lesson = await lessonModel.create({
      classId: new Types.ObjectId(),
      startsAt: new Date('2026-09-01T00:00:00Z'),
      durationMin: 60,
      recordings,
    });
    return lesson.id;
  };

  it('повтор того же файла — запись, как она лежит: ссылка из входа не подмешивается', async () => {
    const id = await lessonWith([{ title: 'Файл', videoId: 'v1' }]);

    const found = await findRecordingToPost(lessonModel, id, {
      title: 'Файл',
      videoId: 'v1',
      url: URL_TAKEN,
    });

    expect(found).toMatchObject({ videoId: 'v1' });
    expect(found?.url).toBeUndefined();
  });

  it.each([
    [
      'файл с занятой ссылкой не встал',
      [{ title: 'А', url: URL_TAKEN }],
      { videoId: 'v2' },
    ],
    [
      'ссылка уже стоит у записи с файлом',
      [{ title: 'А', videoId: 'v1', url: URL_TAKEN }],
      {},
    ],
  ])('%s — рассылать нечего', async (_name, stored, extra) => {
    const id = await lessonWith(stored);

    await expect(
      findRecordingToPost(lessonModel, id, { title: 'Б', url: URL_TAKEN, ...extra }),
    ).resolves.toBeNull();
  });

  it('занятие удалили — null', async () => {
    const id = new Types.ObjectId().toString();

    await expect(
      findRecordingToPost(lessonModel, id, { title: 'Б', url: URL_TAKEN }),
    ).resolves.toBeNull();
  });
});
