// Что рассылке записи нужно от занятия — вынесено из recording-broadcast.service.ts
// (файл-храповик, CLAUDE.md).
import type { Types } from 'mongoose';

export interface RecordingLesson {
  classId: Types.ObjectId;
  topic: string;
  startsAt: Date;
  durationMin: number;
  leaderId?: Types.ObjectId;
}

export const RECORDING_LESSON_PROJECTION = {
  classId: 1,
  topic: 1,
  startsAt: 1,
  durationMin: 1,
  leaderId: 1,
} as const;
