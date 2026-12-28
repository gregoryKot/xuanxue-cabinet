// Рассылка записи после «Добавить запись» (docs/PLAN.md §6 «Планирование»).
// LessonsService.addRecording() зовёт `ensureForRecording` всегда — идемпотентность
// живёт в уникальном индексе (lessonId, recordingKey), не в проверке результата
// апдейта: повтор с тем же url/file_id находит уже созданную рассылку и лишь
// досоздаёт недостающие доставки (insertBroadcastWithDeliveries), как и
// планировщик ссылок. Отбор каналов и текст поста — те же функции, что у него
// же (broadcast-channels.queries.ts, broadcast-planner.render.ts), не копия.
import { Injectable, Logger } from '@nestjs/common';
import type { DateTime } from 'luxon';
import type { Types } from 'mongoose';
import type { Recording } from '@xuanxue/shared';
import { errorMessage, errorStack } from '../common/error-info';
import { SettingsService } from '../settings/settings.service';
import { UsersService } from '../users/users.service';
import { findGroupChannelIds, noChannelsReason } from './broadcast-channels.queries';
import { CANCEL_REASON as REASON } from './broadcast-cancel-reasons';
import { buildRecordingText } from './broadcast-planner.render';
import { findClassForRecording } from './broadcast-planner.queries';
import { cabinetFileOnlyId, recordingKeyOf } from './recording-key';
import { RecordingPublicLinkService } from './recording-public-link.service';
import { RECORDING_LESSON_PROJECTION, type RecordingLesson } from './recording-lesson';
import { BroadcastModels } from './broadcast-models.provider';
import {
  insertBroadcastWithDeliveries,
  insertCancelledPlaceholder,
} from './broadcast.inserts';

@Injectable()
export class RecordingBroadcastService {
  private readonly logger = new Logger(RecordingBroadcastService.name);

  constructor(
    private readonly models: BroadcastModels,
    private readonly settingsService: SettingsService,
    private readonly usersService: UsersService,
    private readonly publicLink: RecordingPublicLinkService,
  ) {}

  /**
   * `lessonId` — дата занятия, в которую запись уже добавлена. Неожиданный
   * сбой не должен уронить ответ `POST /lessons/:id/recording` — запись уже
   * сохранена, поэтому свой try/catch: лог `error` (RUNBOOK §8.1 — тихий
   * отказ рассылки самый дорогой) и cancelled-плейсхолдер с причиной.
   */
  async ensureForRecording(
    lessonId: Types.ObjectId,
    recording: Recording,
    now: DateTime,
  ): Promise<void> {
    try {
      await this.send(lessonId, recording, now);
    } catch (err) {
      const message = errorMessage(err);
      this.logger.error(
        `рассылка записи занятия ${lessonId.toString()} упала: ${message}`,
        errorStack(err),
      );
      try {
        await insertCancelledPlaceholder(
          this.models.broadcastModel,
          {
            kind: 'recording',
            lessonId,
            recordingKey: recordingKeyOf(recording),
            // `message` — текст исключения Mongo/логики, не ответ адаптера
            // канала: токен сюда попасть не может, scrub не нужен.
            reason: `рассылка записи не создалась: ${message}`,
          },
          now,
        );
      } catch {
        // Второй сбой подряд уже залогирован выше — не роняем addRecording повторно.
      }
    }
  }

  private async send(
    lessonId: Types.ObjectId,
    recording: Recording,
    now: DateTime,
  ): Promise<void> {
    // Только файл в кабинете (ADR-0212): старой записи и повтору тут делать нечего.
    const fileId = cabinetFileOnlyId(recording);
    if (fileId && (await this.publicLink.isSettled(lessonId, fileId))) return;

    const lesson = await this.models.lessonModel
      .findById(lessonId, RECORDING_LESSON_PROJECTION)
      .lean<RecordingLesson | null>();
    // Дату удалили между $push и этим вызовом — редкий случай, слать некому.
    if (!lesson) return;

    const cls = await findClassForRecording(this.models.classModel, lesson.classId);
    if (!cls) return this.cancel(lessonId, recording, REASON.noClass, now);
    if (!cls.active) return this.cancel(lessonId, recording, REASON.classDisabled, now);

    const channelIds = await findGroupChannelIds(this.models.channelModel, cls);
    if (channelIds.length === 0) {
      return this.cancel(lessonId, recording, noChannelsReason(cls), now);
    }

    const publish = async (posted: Recording): Promise<void> => {
      const settings = await this.settingsService.get();
      const text = await buildRecordingText(
        this.usersService,
        lesson,
        cls,
        posted,
        settings.templates,
        now,
      );
      await insertBroadcastWithDeliveries(
        this.models.broadcastModel,
        this.models.deliveryModel,
        {
          kind: 'recording',
          lessonId,
          recordingKey: recordingKeyOf(recording),
          channelIds,
          telegramFileId: recording.telegramFileId,
          text,
          scheduledAt: now.toJSDate(),
        },
      );
    };
    if (!fileId) return publish(recording);
    // Ссылку открываем последней: раньше могло оказаться, что слать некуда.
    if (!(await this.publicLink.publishWithLink(lessonId, fileId, recording, publish))) {
      await this.cancel(lessonId, recording, REASON.noPublicUrl, now);
    }
  }

  private async cancel(
    lessonId: Types.ObjectId,
    recording: Recording,
    reason: string,
    now: DateTime,
  ): Promise<void> {
    await insertCancelledPlaceholder(
      this.models.broadcastModel,
      { kind: 'recording', lessonId, recordingKey: recordingKeyOf(recording), reason },
      now,
    );
    this.logger.warn(
      `рассылка записи пропущена: занятие ${lessonId.toString()}: ${reason}`,
    );
  }
}
