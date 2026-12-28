// Рассылка записи только файлом (ADR-0212) против настоящей Mongo: в пост идёт наша
// ссылка без входа, токен открывается только когда есть куда слать, повтор и старые
// записи не присылают ничего и не открывают закрытое.
import { ConfigService } from '@nestjs/config';
import { DateTime } from 'luxon';
import { Types, type Model } from 'mongoose';
import { ChannelRecord, ChannelSchema } from '../channels/channel.schema';
import { DeliveryRecord, DeliverySchema } from '../deliveries/delivery.schema';
import { LessonVideoShareService } from '../lesson-videos/lesson-video-share.service';
import {
  openLessonVideoDb,
  type LessonVideoDb,
} from '../lesson-videos/lesson-video.test-support';
import type { StoredRecording } from '../lessons/lesson-recording.subdoc';
import { SettingsRecord, SettingsSchema } from '../settings/settings.schema';
import { SettingsService } from '../settings/settings.service';
import { UserRecord, UserSchema } from '../users/user.schema';
import { UsersService } from '../users/users.service';
import { decrypt } from '../utils/encryption';
import { BroadcastModels } from './broadcast-models.provider';
import { RecordingBroadcastService } from './recording-broadcast.service';
import { RecordingPublicLinkService } from './recording-public-link.service';

const NOW = DateTime.fromISO('2026-12-28T18:00:00Z', { zone: 'utc' });
const SITE = 'https://school.example';

describe('RecordingBroadcastService: запись только файлом', () => {
  let db: LessonVideoDb;
  let channelModel: Model<ChannelRecord>;
  let deliveryModel: Model<DeliveryRecord>;
  let share: LessonVideoShareService;
  let settings: SettingsService;
  let service: RecordingBroadcastService;
  let serviceWithoutSite: RecordingBroadcastService;

  beforeAll(async () => {
    db = await openLessonVideoDb();
    const { connection } = db.memory;
    channelModel = connection.model<ChannelRecord>(ChannelRecord.name, ChannelSchema);
    deliveryModel = connection.model<DeliveryRecord>(DeliveryRecord.name, DeliverySchema);
    await db.broadcastModel.syncIndexes();
    await deliveryModel.syncIndexes();
    const users = new UsersService(
      connection.model<UserRecord>(UserRecord.name, UserSchema),
    );
    settings = new SettingsService(
      connection.model<SettingsRecord>(SettingsRecord.name, SettingsSchema),
      db.lessonModel,
      db.classModel,
      users,
    );
    const models = new BroadcastModels(
      db.lessonModel,
      db.classModel,
      channelModel,
      db.broadcastModel,
      deliveryModel,
    );
    share = new LessonVideoShareService(db.model, db.lessonModel, db.broadcastModel);
    const build = (env: Record<string, string>): RecordingBroadcastService =>
      new RecordingBroadcastService(
        models,
        settings,
        users,
        new RecordingPublicLinkService(models, share, new ConfigService(env)),
      );
    service = build({ PUBLIC_URL: SITE });
    serviceWithoutSite = build({ PUBLIC_URL: '' });
  }, 60_000);

  afterAll(async () => {
    await db.memory.stop();
  });

  afterEach(async () => {
    await db.clear();
    await channelModel.deleteMany({});
    await deliveryModel.deleteMany({});
  });

  async function seed(
    extra: Partial<StoredRecording> = { autoPost: true },
    { withChannel = true, active = true, videoStatus = 'ready' as const } = {},
  ) {
    const groupId = new Types.ObjectId();
    if (withChannel) {
      await channelModel.create({
        type: 'telegram',
        title: 'Канал школы',
        config: '{}',
        target: '',
        active: true,
        groupIds: [groupId],
      });
    }
    const cls = await db.classModel.create({
      title: 'Тайцзи',
      format: 'online',
      active,
      groupIds: [groupId],
    });
    const videoId = await db.createVideo(videoStatus);
    const recording: StoredRecording = { title: 'Разминка', videoId, ...extra };
    const lesson = await db.lessonModel.create({
      classId: cls._id,
      startsAt: NOW.minus({ hours: 1 }).toJSDate(),
      durationMin: 60,
      topic: 'Тема',
      recordings: [recording],
    });
    return { lessonId: lesson._id, videoId, recording };
  }

  const tokenOf = async (videoId: string): Promise<string | undefined> =>
    (await db.model.findById(videoId).lean())?.shareToken;
  const posts = () => db.broadcastModel.find({}).lean();

  it('один пост с адресом /r/<токен>; повтор — тот же один пост и тот же токен', async () => {
    const { lessonId, videoId, recording } = await seed();

    await service.ensureForRecording(lessonId, recording, NOW);
    const token = await tokenOf(videoId);
    await service.ensureForRecording(lessonId, recording, NOW);

    const [post, ...rest] = await posts();
    expect(rest).toEqual([]);
    expect(post?.status).toBe('scheduled');
    expect(post?.recordingKey).toBe(videoId);
    expect(token).toBeDefined();
    expect(decrypt(post?.text)).toBe(`Разминка: Тема — ${SITE}/r/${token}`);
    expect(await tokenOf(videoId)).toBe(token);
    await expect(deliveryModel.countDocuments({})).resolves.toBe(1);
  });

  it('учитель закрыл доступ — повтор не открывает ссылку заново', async () => {
    const { lessonId, videoId, recording } = await seed();
    await service.ensureForRecording(lessonId, recording, NOW);
    await share.close(videoId);

    await service.ensureForRecording(lessonId, recording, NOW);

    expect(await tokenOf(videoId)).toBeUndefined();
    await expect(posts()).resolves.toHaveLength(1);
  });

  it('пост есть, доставок нет (сбой между вставками) — повтор их досоздаёт', async () => {
    const { lessonId, recording } = await seed();
    await service.ensureForRecording(lessonId, recording, NOW);
    await deliveryModel.deleteMany({});

    await service.ensureForRecording(lessonId, recording, NOW);

    await expect(deliveryModel.countDocuments({})).resolves.toBe(1);
  });

  it('пост отменён — повтор не досылает и ссылку не открывает', async () => {
    const { lessonId, videoId, recording } = await seed(undefined, {
      withChannel: false,
    });
    await service.ensureForRecording(lessonId, recording, NOW);

    await service.ensureForRecording(lessonId, recording, NOW);

    await expect(posts()).resolves.toHaveLength(1);
    await expect(deliveryModel.countDocuments({})).resolves.toBe(0);
    expect(await tokenOf(videoId)).toBeUndefined();
  });

  it('запись до ADR-0212 (без отметки) — ни поста, ни ссылки', async () => {
    const { lessonId, videoId, recording } = await seed({});

    await service.ensureForRecording(lessonId, recording, NOW);

    await expect(posts()).resolves.toEqual([]);
    expect(await tokenOf(videoId)).toBeUndefined();
  });

  it('занятие удалено — ни поста, ни ссылки', async () => {
    const { lessonId, videoId, recording } = await seed();
    await db.lessonModel.deleteOne({ _id: lessonId });

    await service.ensureForRecording(lessonId, recording, NOW);

    await expect(posts()).resolves.toEqual([]);
    expect(await tokenOf(videoId)).toBeUndefined();
  });

  it('есть внешняя ссылка — в посте она, ссылка без входа не открыта', async () => {
    const { lessonId, videoId, recording } = await seed({ url: 'https://youtu.be/abc' });

    await service.ensureForRecording(lessonId, recording, NOW);

    const [post] = await posts();
    expect(decrypt(post?.text)).toContain('https://youtu.be/abc');
    expect(decrypt(post?.text)).not.toContain('/r/');
    expect(await tokenOf(videoId)).toBeUndefined();
  });

  it('пост не собрался — ссылка, открытая этим вызовом, закрыта', async () => {
    const { lessonId, videoId, recording } = await seed();
    jest.spyOn(settings, 'get').mockRejectedValueOnce(new Error('Mongo моргнула'));

    await service.ensureForRecording(lessonId, recording, NOW);

    expect(await tokenOf(videoId)).toBeUndefined();
    const [post] = await posts();
    expect(post?.status).toBe('cancelled');
  });

  it('пост не собрался — ссылку, открытую учителем раньше, не трогаем', async () => {
    const { lessonId, videoId, recording } = await seed();
    const { token } = await share.open(videoId, lessonId.toString());
    jest.spyOn(settings, 'get').mockRejectedValueOnce(new Error('Mongo моргнула'));

    await service.ensureForRecording(lessonId, recording, NOW);

    expect(await tokenOf(videoId)).toBe(token);
  });

  it('рассылка встала, а доставки нет — ссылку из поста не закрываем', async () => {
    const { lessonId, videoId, recording } = await seed();
    jest
      .spyOn(deliveryModel, 'insertMany')
      .mockRejectedValueOnce(new Error('Mongo моргнула'));

    await service.ensureForRecording(lessonId, recording, NOW);

    expect(await tokenOf(videoId)).toBeDefined();
  });

  it('и закрыть не получилось — рассылка всё равно отменена с исходной причиной', async () => {
    const { lessonId, recording } = await seed();
    jest.spyOn(settings, 'get').mockRejectedValueOnce(new Error('Mongo моргнула'));
    jest.spyOn(share, 'close').mockRejectedValueOnce(new Error('и тут'));

    await service.ensureForRecording(lessonId, recording, NOW);

    const [post] = await posts();
    expect(decrypt(post?.text)).toContain('Mongo моргнула');
  });

  it.each([
    ['у группы нет канала', { withChannel: false }, 'у группы занятия нет канала'],
    ['класс выключен', { active: false }, 'класс выключен'],
  ])('%s — отмена с причиной, ссылка не открыта', async (_name, options, reason) => {
    const { lessonId, videoId, recording } = await seed(undefined, options);

    await service.ensureForRecording(lessonId, recording, NOW);

    const [post] = await posts();
    expect(post?.status).toBe('cancelled');
    expect(decrypt(post?.text)).toBe(reason);
    expect(await tokenOf(videoId)).toBeUndefined();
  });

  it('PUBLIC_URL не задан — отмена с причиной, а не пост с пустой ссылкой', async () => {
    const { lessonId, videoId, recording } = await seed();

    await serviceWithoutSite.ensureForRecording(lessonId, recording, NOW);

    const [post] = await posts();
    expect(post?.status).toBe('cancelled');
    expect(decrypt(post?.text)).toContain('PUBLIC_URL');
    expect(await tokenOf(videoId)).toBeUndefined();
    await expect(deliveryModel.countDocuments({})).resolves.toBe(0);
  });

  it('видео ещё не готово — отмена с причиной, поста с пустой ссылкой нет', async () => {
    const { lessonId, recording } = await seed(undefined, {
      videoStatus: 'uploading' as 'ready',
    });

    await service.ensureForRecording(lessonId, recording, NOW);

    const [post] = await posts();
    expect(post?.status).toBe('cancelled');
    expect(decrypt(post?.text)).toContain('рассылка записи не создалась');
    await expect(deliveryModel.countDocuments({})).resolves.toBe(0);
  });
});
