// Стоит ли действующая ссылка без входа в посте о записи (ADR-0212). Отвечаем по
// самому тексту поста, а не по факту рассылки: после «закрыть — открыть» токен
// другой, а у записи с внешней ссылкой нашего адреса в посте нет вовсе.
import type { Model, Types } from 'mongoose';
import { decrypt } from '../utils/encryption';
import type { BroadcastRecord } from './broadcast.schema';

export async function isLinkInRecordingPost(
  broadcastModel: Model<BroadcastRecord>,
  lessonId: Types.ObjectId,
  videoId: string,
  token: string,
): Promise<boolean> {
  const post = await broadcastModel
    .findOne(
      { lessonId, recordingKey: videoId, status: { $ne: 'cancelled' } },
      { text: 1 },
    )
    .lean<{ text: string } | null>();
  return decrypt(post?.text)?.includes(token) === true;
}
