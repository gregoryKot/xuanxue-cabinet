// Когда панель плеера видна (ADR-0208). Чистая логика без таймеров: таймер
// «3 секунды без касаний» живёт в useChromeVisibility.ts и сообщает сюда
// только итог — `isAwake`.
export const AUTO_HIDE_MS = 3000;

export interface VisibilityInput {
  isPlaying: boolean;
  isWaiting: boolean;
  isEnded: boolean;
  /** Клавиатурный фокус внутри панели: пользователь не должен терять кнопку. */
  hasFocus: boolean;
  /** С последнего касания или движения мыши прошло меньше AUTO_HIDE_MS. */
  isAwake: boolean;
  /** Человек сам спрятал панель тапом по видео; снимается следующим касанием. */
  isDismissed: boolean;
}

/** Во время игры панель уходит через 3 с без касаний. На паузе она видна, пока
 * человек сам не спрятал её тапом: центральный ряд закрывает фигуру учителя, а
 * на паузе как раз рассматривают позу. При загрузке и в конце записи видна
 * всегда: человек стоит в паре метров от телефона и должен видеть, что
 * происходит. Мышь панель не держит: в полном экране курсор всегда над плеером. */
export function isChromeVisible(input: VisibilityInput): boolean {
  if (input.isWaiting || input.isEnded || input.hasFocus) return true;
  return input.isPlaying ? input.isAwake : !input.isDismissed;
}
