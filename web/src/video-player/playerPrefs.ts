// Скорость и зеркало плеера — общие настройки устройства, не записи (ADR-0208,
// шаг 14): человек, который разбирает форму замедленно, хочет так же и в
// следующей записи. Хранятся в localStorage и никуда не уходят; недоступное
// хранилище (приватный режим) не мешает — настройки живут до перезагрузки в
// памяти. Чтение для React — `useSyncExternalStore` по строке: она примитив,
// поэтому снимок стабилен без кэша объектов (и тест не тащит кэш между кейсами).
const STORAGE_KEY = 'xuanxue.playerPrefs';

/** Порядок цикла: ученики чаще замедляют, чем ускоряют, поэтому после «1×»
 * идёт «0,75×», затем «0,5×»; ускорение — в хвосте цикла. */
export const PLAYBACK_RATES = [1, 0.75, 0.5, 1.25, 1.5] as const;
const DEFAULT_RATE: number = PLAYBACK_RATES[0];

export interface PlayerPrefs {
  rate: number;
  isMirrored: boolean;
  /** Подсказка про зеркало показана — второй раз её не повторяем. */
  hasSeenMirrorHint: boolean;
}

export const DEFAULT_PREFS: PlayerPrefs = {
  rate: DEFAULT_RATE,
  isMirrored: false,
  hasSeenMirrorHint: false,
};

export function nextRate(current: number): number {
  const index = PLAYBACK_RATES.findIndex((rate) => rate === current);
  if (index < 0) return DEFAULT_RATE;
  // После последней скорости круг замыкается на первую, она же по умолчанию.
  return PLAYBACK_RATES[index + 1] ?? DEFAULT_RATE;
}

/** «0,75×» — десятичная запятая, как в остальных текстах кабинета. */
export function formatRate(rate: number): string {
  return `${String(rate).replace('.', ',')}×`;
}

/** Чужое или битое значение даёт настройки по умолчанию, по полю отдельно. */
export function parsePrefs(raw: string | null): PlayerPrefs {
  let parsed: unknown;
  try {
    parsed = raw === null ? null : JSON.parse(raw);
  } catch {
    return DEFAULT_PREFS;
  }
  if (typeof parsed !== 'object' || parsed === null) return DEFAULT_PREFS;
  const record = parsed as Record<string, unknown>;
  return {
    rate: PLAYBACK_RATES.find((rate) => rate === record.rate) ?? DEFAULT_RATE,
    isMirrored: record.isMirrored === true,
    hasSeenMirrorHint: record.hasSeenMirrorHint === true,
  };
}

// Запасная копия на случай, когда localStorage не принимает запись (переполнен,
// старый приватный режим Safari: `getItem` при этом работает и вернул бы прежнее
// значение): настройка держится до перезагрузки страницы, а не пропадает с
// первого нажатия. Пока запись удаётся, копии нет.
let fallbackRaw: string | null = null;
const listeners = new Set<() => void>();

export function readRawPrefs(): string | null {
  if (fallbackRaw !== null) return fallbackRaw;
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return fallbackRaw;
  }
}

export function updatePrefs(patch: Partial<PlayerPrefs>): void {
  const raw = JSON.stringify({ ...parsePrefs(readRawPrefs()), ...patch });
  try {
    localStorage.setItem(STORAGE_KEY, raw);
    fallbackRaw = null;
  } catch {
    // переполнено или недоступно — остаётся копия в памяти
    fallbackRaw = raw;
  }
  listeners.forEach((listener) => listener());
}

/** Подписка на правки: из этой вкладки (несколько плееров на странице) и из
 * соседних (событие `storage`). */
export function subscribePrefs(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}
