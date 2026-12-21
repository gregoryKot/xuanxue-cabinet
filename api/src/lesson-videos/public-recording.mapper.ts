// Проекция записи занятия для человека без входа (ADR-0204): явный allowlist из
// пяти полей, как public-lesson.mapper.ts. Входной тип не объявляет ни Zoom, ни
// заметок, ни ведущих, ни id видео, ни ключа R2 — новое поле в схеме занятия или
// видео само наружу не уедет; spec проверяет точный набор ключей.
import type { PublicRecordingDto } from '@xuanxue/shared';
import { toIsoUtc } from '../common/iso-date';

export interface PublicRecordingInput {
  title: string;
  className: string;
  topic: string;
  startsAt: Date;
  hasPoster: boolean;
}

export function toPublicRecordingDto(input: PublicRecordingInput): PublicRecordingDto {
  return {
    title: input.title,
    className: input.className,
    topic: input.topic,
    startsAt: toIsoUtc(input.startsAt),
    hasPoster: input.hasPoster,
  };
}
