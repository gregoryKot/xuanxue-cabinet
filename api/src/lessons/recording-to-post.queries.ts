// Что из добавленного в занятие уходит в рассылку записи (ADR-0212).
import type { Model } from 'mongoose';
import type { Recording } from '@xuanxue/shared';
import { recordingKeyOf } from '../broadcasts/recording-key';
import type { StoredRecording } from './lesson-recording.subdoc';
import type { LessonRecord } from './lesson.schema';

/** Что рассылать после добавления: запись с тем же ключом рассылки, как она реально
 * лежит в занятии. `null` — запись не встала, потому что её ссылка занята другой: о той
 * пост уже ушёл, и второй с той же ссылкой не нужен (ADR-0212). */
export async function findRecordingToPost(
  model: Model<LessonRecord>,
  id: string,
  added: Recording,
): Promise<Recording | null> {
  const lesson = await model
    .findById(id, { recordings: 1 })
    .lean<{ recordings: StoredRecording[] } | null>();
  const key = recordingKeyOf(added);
  return lesson?.recordings.find((stored) => recordingKeyOf(stored) === key) ?? null;
}
