// Когда панель плеера видна (ADR-0208). Чистая логика без таймеров: таймер
// «3 секунды без касаний» живёт в useChromeVisibility.ts и сообщает сюда
// только итог — `isAwake`.
export const AUTO_HIDE_MS = 3000;

export interface VisibilityInput {
  isPlaying: boolean;
  isWaiting: boolean;
  /** Фокус внутри панели: клавиатурный пользователь не должен терять кнопку. */
  hasFocus: boolean;
  /** Мышь над плеером. Касание пальцем сюда не попадает. */
  isHovered: boolean;
  /** С последнего касания или движения мыши прошло меньше AUTO_HIDE_MS. */
  isAwake: boolean;
}

/** Скрыта панель только во время игры без ожидания, фокуса и мыши. На паузе, в
 * конце записи и при загрузке она видна всегда: человек стоит в паре метров от
 * телефона и должен видеть, что происходит. */
export function isChromeVisible(input: VisibilityInput): boolean {
  if (!input.isPlaying || input.isWaiting) return true;
  return input.hasFocus || input.isHovered || input.isAwake;
}
