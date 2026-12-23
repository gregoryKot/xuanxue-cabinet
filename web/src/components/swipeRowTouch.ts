// Чистые решения жеста «смахнуть строку» (useSwipeRow.ts): какой палец ведём
// и чем кончается смах. Отдельно от хука, чтобы проверять без React.

/** Скорость, px/мс, выше которой смах засчитывается независимо от пути:
 * нативные списки отзываются на короткий быстрый смах. Значение из разбора
 * жестов Эмиля Ковальски — отделяет бросок пальца от неспешного ведения. */
const FLICK_VELOCITY = 0.11;

interface Release {
  /** Путь пальца по горизонтали от начала касания: влево — отрицательный. */
  dx: number;
  /** Сколько длилось касание, по `event.timeStamp`. */
  elapsedMs: number;
  /** Сдвиг слоя содержимого в момент отпускания. */
  offset: number;
  /** Сдвиг, за которым медленный жест оставляет строку открытой. */
  openThreshold: number;
}

/** Останется ли строка открытой после отпускания пальца. */
export function isOpenAfterRelease(release: Release): boolean {
  const { dx, elapsedMs, offset, openThreshold } = release;
  // Без положительного времени скорости нет (деление на ноль) — тогда по пути.
  const isFlick = elapsedMs > 0 && Math.abs(dx) / elapsedMs > FLICK_VELOCITY;
  return isFlick ? dx < 0 : offset > openThreshold;
}

/** Палец с этим `identifier`, если он ещё на экране. Искать по номеру, а не
 * брать `touches[0]`: после отрыва первого пальца там окажется второй, и
 * строка прыгнула бы к нему. */
export function findTouch<T extends { identifier: number }>(
  touches: ArrayLike<T>,
  identifier: number,
): T | undefined {
  return Array.from(touches).find((touch) => touch.identifier === identifier);
}
