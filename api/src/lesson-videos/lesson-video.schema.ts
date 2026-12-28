// Запись занятия файлом (ADR-0180, PLAN §18 слой 1) — байты лежат в Cloudflare R2
// (ADR-0057), здесь только ключ объекта и метаданные. Состояние загрузки частями
// (ключ, части, статус, метка сборки, ADR-0165) — общий класс
// video-uploads/video-upload.schema.ts: файл записи грузится тем же ядром, что
// видео вопроса и видео-ответ. Данные школы (ADR-0010): загружает штат, смотрит
// любой вошедший, но только готовое видео, на которое ссылается запись занятия
// (`lessons.recordings.videoId`) — то же правило видимости, что у архива занятий
// (ADR-0114); решает LessonVideosService, не схема.
// Срок хранения: пока на видео ссылается запись занятия; видео-сирота старше суток
// (загрузили и не привязали) и брошенная загрузка (`uploading`) —
// LessonVideoSweepService. Срок по дням (настройка школы) — отдельный слой.
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';
import { plain, type FieldPolicy } from '../common/field-policy';
import { USER_MODEL_NAME } from '../users/user-data.registry';
import {
  VIDEO_UPLOAD_FIELD_POLICY,
  VideoUploadRecord,
} from '../video-uploads/video-upload.schema';

@Schema({ timestamps: true, collection: 'lesson_videos' })
export class LessonVideoRecord extends VideoUploadRecord {
  // Кто загрузил — не признак владения (данные школы, ADR-0010), просто ссылка.
  // См. USER_REFERENCE_PATHS (user-data.registry.ts). По нему же проверяется, чью
  // загрузку частями продолжает штат: чужая — 404.
  @Prop({ type: SchemaTypes.ObjectId, ref: USER_MODEL_NAME, required: false })
  createdBy?: Types.ObjectId;

  // Ссылка на запись без входа (ADR-0204): случайные 24 байта base64url. Нет поля —
  // ссылка закрыта; создаётся не при загрузке, а когда штат просит ссылку, так что
  // видео открывается только осознанным действием. Закрытие — `$unset`, новый токен
  // другой, старая ссылка мертва навсегда.
  @Prop({ type: String, required: false })
  shareToken?: string;

  // Занятие, к которому привязана ссылка: пара «видео + занятие». Видео сняли с
  // этого занятия — ссылка отвечает 404, даже если видео поставили в другое.
  // Снимается вместе с токеном.
  @Prop({ type: SchemaTypes.ObjectId, required: false })
  shareLessonId?: Types.ObjectId;

  // Сколько раз по ссылке запускали просмотр (`POST /public/recordings/:token/views`,
  // один раз на первое событие playing). Переживает закрытие ссылки.
  @Prop({ type: Number, required: false })
  shareViews?: number;

  // Счётчики воспроизведения (ADR-0206): сколько раз запись запускали (`plays`), сколько
  // раз плеер сдался (`playFailures`) и сумма миллисекунд до первого кадра по
  // `firstFrameSamples` запускам. Только числа на самой записи — ни человека, ни IP, ни
  // времени просмотра. Атомарный `$inc`; нет поля — ноль (expand: старый код их не знает).
  // Срок хранения: живут, пока жива запись (удаляются вместе с документом).
  @Prop({ type: Number, required: false })
  plays?: number;

  @Prop({ type: Number, required: false })
  playFailures?: number;

  @Prop({ type: Number, required: false })
  firstFrameMsTotal?: number;

  @Prop({ type: Number, required: false })
  firstFrameSamples?: number;

  // Занятие, в которое загрузка встанет сама, когда её завершат (ADR-0207). Нет поля —
  // загрузка старым путём `POST /lesson-videos/uploads`, запись в занятие ставит экран.
  // Хранится как есть: занятие могли удалить, тогда `complete` отвечает 404, а файл
  // уберёт уборщик сирот. Срок: живёт с документом.
  @Prop({ type: SchemaTypes.ObjectId, required: false })
  lessonId?: Types.ObjectId;

  // Название и ссылка будущей записи занятия (ADR-0207): с первого запроса, чтобы
  // `complete` поставил запись без участия экрана. Как `lessons.recordings.title/url`.
  @Prop({ type: String, required: false })
  title?: string;

  @Prop({ type: String, required: false })
  url?: string;

  // Ссылку учитель вписал с ошибкой: запись встаёт без поста в каналы (ADR-0212).
  // Нет поля — пост как обычно. Срок: живёт с документом.
  @Prop({ type: Boolean, required: false })
  holdPost?: boolean;

  // Бот уже сообщил учителю (ADR-0210): «запись загружена и встала в занятие» и «загрузка
  // остановилась». Ставятся атомарно ДО отправки (claim-once), при сбое отправки снимаются.
  // Нет поля — не сообщали (expand: старый код их не знает). Срок: живут с документом.
  @Prop({ type: Date, required: false })
  readyNoticeAt?: Date;

  @Prop({ type: Date, required: false })
  stalledNoticeAt?: Date;
}

export const LessonVideoSchema = SchemaFactory.createForClass(LessonVideoRecord);
// Уборщик сирот ищет видео старше суток; `_id` вторым ключом — чтобы `$nin` по
// используемым отсеивался по ключам индекса (тот же приём, что exam-video.schema.ts).
LessonVideoSchema.index({ createdAt: 1, _id: 1 });
// Продолжение загрузки (ADR-0165): незаконченная загрузка того же учителя с тем же файлом.
LessonVideoSchema.index({ createdBy: 1, status: 1 });
// Незаконченные и готовые загрузки занятия (ADR-0207): число и страховочная привязка.
LessonVideoSchema.index({ lessonId: 1, status: 1 });
// Готовые за последние сутки: шаг тика «запись загружена» (ADR-0210).
LessonVideoSchema.index({ status: 1, completedAt: 1 });
// Уборщик брошенных загрузок (`status: 'uploading'` старше недели).
LessonVideoSchema.index({ status: 1, updatedAt: 1 });

// Поиск публичной записи по токену (ADR-0204). Частичный уникальный: у видео без
// ссылки поля нет, и они в индекс не попадают.
LessonVideoSchema.index(
  { shareToken: 1 },
  { unique: true, partialFilterExpression: { shareToken: { $type: 'string' } } },
);

// Остальные решения — в VIDEO_UPLOAD_FIELD_POLICY (encryption-coverage.spec.ts
// требует решение для каждого поля).
export const LESSON_VIDEO_FIELD_POLICY: FieldPolicy = {
  ...VIDEO_UPLOAD_FIELD_POLICY,
  // По токену ищем запросом к индексу, шифртекст этого не позволил бы. Риск тот же,
  // что у recordings.url (SECURITY §11): утечка базы раскрывает ссылки, а не людей.
  shareToken: plain('по нему ищем; риск как у recordings.url, SECURITY §11'),
  // Те же поля, что у записи занятия, и то же решение: публикуются в посте канала.
  title: plain('публикуется в посте, как lessons.recordings.title'),
  url: plain('ссылка на запись, принятый риск SECURITY §11, как lessons.recordings.url'),
};
