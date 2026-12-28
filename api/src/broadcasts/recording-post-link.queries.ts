// Что за ссылка без входа стоит в посте о записи (ADR-0212). Отвечаем по самому тексту
// поста, а не по факту рассылки: после «закрыть — открыть» токен другой, а у записи с
// внешней ссылкой нашего адреса в посте нет вовсе.
import type { Model, Types } from 'mongoose';
import { PUBLIC_RECORDING_PATH_PREFIX } from '@xuanxue/shared';
import { decrypt } from '../utils/encryption';
import type { BroadcastRecord } from './broadcast.schema';

const ANY_PUBLIC_LINK = new RegExp(`${PUBLIC_RECORDING_PATH_PREFIX}/[A-Za-z0-9_-]{32}`);

/** `current` — в посте действующая ссылка, `stale` — прежняя, уже мёртвая. */
export async function findRecordingPostLink(
  broadcastModel: Model<BroadcastRecord>,
  lessonId: Types.ObjectId,
  videoId: string,
  token: string,
): Promise<'current' | 'stale' | null> {
  const post = await broadcastModel
    .findOne(
      { lessonId, recordingKey: videoId, status: { $ne: 'cancelled' } },
      { text: 1 },
    )
    .lean<{ text: string } | null>();
  const text = decrypt(post?.text);
  if (text?.includes(token)) return 'current';
  return text && ANY_PUBLIC_LINK.test(text) ? 'stale' : null;
}
