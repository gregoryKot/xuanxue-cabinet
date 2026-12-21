// Состояние плеера до запуска (ADR-0208): кадр с кнопкой → «Загружаем…» → видео.
// Чистая машина без DOM, чтобы переходы проверялись тестом, а не руками на
// телефоне. `failed` рисуется как кадр с кнопкой: `video.play()` отклонён
// (политика автозапуска, обрыв), и вечной загрузки быть не должно.
export type PlayerStatus = 'poster' | 'starting' | 'playing' | 'failed';
export type PlayerEvent = 'press' | 'playing' | 'rejected';

export function reducePlayerStatus(
  status: PlayerStatus,
  event: PlayerEvent,
): PlayerStatus {
  // Первый кадр пошёл — вне зависимости от того, кто запустил видео.
  if (event === 'playing') return 'playing';
  if (event === 'press') {
    return status === 'poster' || status === 'failed' ? 'starting' : status;
  }
  return status === 'starting' ? 'failed' : status;
}

/** Кадр и кнопка закрывают видео, пока оно не пошло. */
export function isCoverVisible(status: PlayerStatus): boolean {
  return status !== 'playing';
}
