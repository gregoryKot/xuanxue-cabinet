// Запись занятия как субдокумент `lessons.recordings` — вынесена из lesson.schema.ts
// (файл-храповик CLAUDE.md «Храповики»: схема занятия на границе 150 строк). Решения о
// шифровании полей записи — LESSON_FIELD_POLICY рядом со схемой занятия.
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { Recording } from '@xuanxue/shared';

/** Запись, как она лежит в занятии. `autoPost` — служебная отметка, в DTO не
 * отдаётся: запись только-файлом добавлена так, что о ней шлётся пост (ADR-0212). */
export interface StoredRecording extends Recording {
  autoPost?: boolean;
}

@Schema({ _id: true })
class RecordingSubdoc implements StoredRecording {
  @Prop({ type: String, required: true })
  title!: string;

  @Prop({ type: String, required: false })
  url?: string;

  @Prop({ type: String, required: false })
  telegramFileId?: string;

  // id видео записи (`lesson_videos`, ADR-0180) — строкой, как `exam_items.videoId`.
  // Файл, ссылка и file_id живут вместе: одна запись — один пост.
  @Prop({ type: String, required: false })
  videoId?: string;

  // Только у записей только-файлом с ADR-0212: у старых отметки нет, задним числом
  // в каналы они не уходят.
  @Prop({ type: Boolean, required: false })
  autoPost?: boolean;
}

export const RecordingSchema = SchemaFactory.createForClass(RecordingSubdoc);
