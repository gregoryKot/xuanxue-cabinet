// Ключ загрузки видео-ответа в сторе (video-upload/videoUploadStore.ts): одна загрузка
// на пару «попытка + вопрос». По префиксу попытки подвал формы спрашивает, идёт ли хоть
// одна загрузка её ответов (useAttemptSubmitFlow.ts, аудит 2026-10-01): загрузка
// другой попытки отправку этой не держит.
export function attemptUploadKeyPrefix(attemptId: string): string {
  return `attempt-answer:${attemptId}:`;
}

export function attemptUploadKey(attemptId: string, itemId: string): string {
  return `${attemptUploadKeyPrefix(attemptId)}${itemId}`;
}
