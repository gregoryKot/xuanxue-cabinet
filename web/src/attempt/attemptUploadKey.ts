// Ключ загрузки видео-ответа в сторе (video-upload/videoUploadStore.ts): одна загрузка
// на пару «попытка + вопрос». По префиксу подвал формы спрашивает, идёт ли хоть одна
// загрузка ответа (useAttemptSubmitFlow.ts, аудит 2026-10-01).
export const ATTEMPT_UPLOAD_KEY_PREFIX = 'attempt-answer:';

export function attemptUploadKey(attemptId: string, itemId: string): string {
  return `${ATTEMPT_UPLOAD_KEY_PREFIX}${attemptId}:${itemId}`;
}
