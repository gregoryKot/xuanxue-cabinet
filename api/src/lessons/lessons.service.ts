// CRUD дат занятий (данные школы, ADR-0010: доступ по роли, не по владельцу).
// Инкапсулирует шифрование секретов (CLAUDE.md «Данные») — контроллер только валидирует
// тело и зовёт эти методы (образец — ClassesService). Тело create/addRecording —
// lessons.create.ts/lessons.recording.ts, запросы и ошибки — lessons.queries.ts.
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { DateTime } from 'luxon';
import { Model, type Types } from 'mongoose';
import {
  CLASS_NOT_FOUND_MESSAGE,
  type AddRecordingInput,
  type CreateLessonInput,
  type LessonDto,
  type ListLessonsQuery,
  type UpdateLessonInput,
} from '@xuanxue/shared';
import { NotFoundError } from '../common/errors';
import { decryptRecord, encryptRecord } from '../utils/encryption';
import { BroadcastRecord } from '../broadcasts/broadcast.schema';
import { LessonLinkRebuildService } from '../broadcasts/lesson-link-rebuild.service';
import { RecordingBroadcastService } from '../broadcasts/recording-broadcast.service';
import { ClassRecord } from '../classes/class.schema';
import { LessonVideosService } from '../lesson-videos/lesson-videos.service';
import { MaterialRecord } from '../materials/material.schema';
import { detachMaterialReference } from '../materials/materials.queries';
import { UserRecord } from '../users/user.schema';
import { findLinkBroadcastStatusByLessonId } from './lesson-broadcast-status';
import { updateLesson, type LessonUpdateResult } from './lesson-update';
import { LESSON_ENCRYPT_SCHEMA, LessonRecord } from './lesson.schema';
import { toLessonDto } from './lesson.mapper';
import { buildCreatePayload } from './lessons.create';
import {
  LESSON_NOT_FOUND,
  assertLessonId,
  deleteOneOffLesson,
  findClassTitle,
  findLessonDto,
  findLessonsList,
} from './lessons.queries';
import { findRecordingToPost } from './recording-to-post.queries';
import {
  assertHasRecordingSource,
  assertValidRecordingUrl,
  buildRecordingAddCommand,
  buildRecordingDuplicateConditions,
  buildRecordingPush,
} from './lessons.recording';

@Injectable()
export class LessonsService {
  constructor(
    @InjectModel(LessonRecord.name) private readonly model: Model<LessonRecord>,
    @InjectModel(ClassRecord.name) private readonly classModel: Model<ClassRecord>,
    private readonly recordingBroadcast: RecordingBroadcastService,
    private readonly lessonLinkRebuild: LessonLinkRebuildService,
    @InjectModel(BroadcastRecord.name) private readonly broadcast: Model<BroadcastRecord>,
    @InjectModel(UserRecord.name) private readonly userModel: Model<UserRecord>,
    @InjectModel(MaterialRecord.name)
    private readonly materialModel: Model<MaterialRecord>,
    private readonly lessonVideos: LessonVideosService,
  ) {}

  // Окно и его обязательность — findLessonsList/resolveLessonsWindow
  // (ADR-0078): без тега окно обязательно и сортировка по возрастанию, с
  // тегом без окна — от новых к старым по всей истории (lessons.queries.ts).
  async list(query: ListLessonsQuery): Promise<LessonDto[]> {
    const docs = await findLessonsList(this.model, this.classModel, query);
    // Статус ссылки на карточке (docs/PLAN.md §6 п.3, см. lesson-broadcast-status.ts).
    const statusByLessonId = await findLinkBroadcastStatusByLessonId(
      this.broadcast,
      docs.map((doc) => doc._id),
    );
    return docs.map((doc) => {
      const status = statusByLessonId.get(doc._id.toString());
      return toLessonDto(decryptRecord(doc, LESSON_ENCRYPT_SCHEMA), status);
    });
  }

  getById(id: string): Promise<LessonDto> {
    return findLessonDto(this.model, id);
  }

  async create(input: CreateLessonInput): Promise<LessonDto> {
    const cls = await this.classModel
      .findById(input.classId, { rules: 1 })
      .lean<{ rules?: { durationMin: number }[] } | null>();
    if (!cls) throw new NotFoundError(CLASS_NOT_FOUND_MESSAGE);
    // Спред в Record: интерфейс без индексной сигнатуры не подходит encryptRecord (как в
    // ClassesService); rules ?? [] — документ без поля не роняет подбор длительности.
    const payload: Record<string, unknown> = {
      ...buildCreatePayload(input, cls.rules ?? []),
    };
    const created = await this.model.create(
      encryptRecord(payload, LESSON_ENCRYPT_SCHEMA),
    );
    return this.getById(created._id.toString());
  }

  update(
    id: string,
    input: UpdateLessonInput,
    now: DateTime,
  ): Promise<LessonUpdateResult> {
    return updateLesson(
      {
        model: this.model,
        userModel: this.userModel,
        lessonLinkRebuild: this.lessonLinkRebuild,
      },
      id,
      input,
      now,
    );
  }

  // Отвязка от materials.lessonIds после удаления, не до: если удаление
  // упадёт (дата из расписания, ConflictError), привязка должна остаться
  // как была (ADR-0056 «Последствия»).
  async remove(id: string): Promise<void> {
    await deleteOneOffLesson(this.model, id);
    await detachMaterialReference(this.materialModel, 'lessonIds', id);
  }

  async addRecording(
    id: string,
    input: AddRecordingInput,
    now: DateTime,
    options: { autoPost?: boolean } = {},
  ): Promise<LessonDto> {
    assertLessonId(id);
    assertHasRecordingSource(input);
    assertValidRecordingUrl(input.url);
    if (input.videoId !== undefined) await this.lessonVideos.assertReady(input.videoId);
    const lesson = await this.model
      .findById(id, { classId: 1 })
      .lean<{ _id: Types.ObjectId; classId: Types.ObjectId } | null>();
    if (!lesson) throw new NotFoundError(LESSON_NOT_FOUND);
    const title = await findClassTitle(this.classModel, lesson.classId);
    const recording = buildRecordingPush(input, title, options.autoPost);
    // Повтор url/file_id/videoId не плодит запись ($nor); `recordingReadyAt` — ADR-0162.
    await this.model.updateOne(
      { _id: id, $nor: buildRecordingDuplicateConditions(input) },
      buildRecordingAddCommand(recording, now),
    );
    // Зовём и на повторе: идемпотентность на уникальном (lessonId, recordingKey), PLAN §6.
    const posted = await findRecordingToPost(this.model, id, recording);
    if (posted) await this.recordingBroadcast.ensureForRecording(lesson._id, posted, now);
    return this.getById(id);
  }
}
