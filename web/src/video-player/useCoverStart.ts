// Запуск видео с кадра (ADR-0208): кнопка «Смотреть» вызывает `video.play()` в
// самом обработчике нажатия — iOS и Chrome разрешают запуск только из жеста, а
// не из эффекта или после `await`. Пока человек не нажал, видео не просит файл
// у хранилища: `preload="none"` стоит, пока кадр есть или ещё грузится.
// Кадра нет или он не загрузился (404, обрыв) — прежний `metadata`: чёрный
// прямоугольник без первого кадра хуже лишнего запроса. «Пока грузится» тоже
// `none`: картинка всегда приходит позже первой отрисовки, и `metadata` на это
// время уже отправил бы запрос к хранилищу, который потом не отменить.
import { useReducer, useState, type RefObject } from 'react';
import { isCoverVisible, reducePlayerStatus, type PlayerStatus } from './playerStatus';

type PosterResult = 'loaded' | 'missing';

interface CoverStartOptions {
  videoRef: RefObject<HTMLVideoElement | null>;
  /** Выключено — плеер нативный, как раньше. */
  isEnabled: boolean;
  /** Адрес кадра; `null` — кадра нет. */
  posterUrl: string | null;
}

export interface CoverStart {
  status: PlayerStatus;
  isCovered: boolean;
  /** Адрес для картинки на сцене; `null` — кадра нет или он не загрузился. */
  coverPoster: string | null;
  preload: 'none' | 'metadata';
  press: () => void;
  onPlaying: () => void;
  onPosterLoad: () => void;
  onPosterError: () => void;
}

export function useCoverStart({
  videoRef,
  isEnabled,
  posterUrl,
}: CoverStartOptions): CoverStart {
  const [status, dispatch] = useReducer(reducePlayerStatus, 'poster');
  // Результат помнится вместе с адресом: другой кадр — снова «ещё не знаем».
  const [posterResult, setPosterResult] = useState<{
    url: string | null;
    result: PosterResult;
  } | null>(null);
  const knownResult = posterResult?.url === posterUrl ? posterResult.result : null;
  const result = posterUrl === null ? 'missing' : knownResult;

  function setResult(next: PosterResult): void {
    setPosterResult({ url: posterUrl, result: next });
  }

  function press(): void {
    if (status === 'starting') return;
    dispatch('press');
    // Синхронно, до любого await. Отказ (политика автозапуска, прерванная
    // загрузка) возвращает кадр с кнопкой, а не вечную «Загрузку».
    Promise.resolve(videoRef.current?.play()).catch(() => dispatch('rejected'));
  }

  return {
    status,
    isCovered: isEnabled && isCoverVisible(status),
    coverPoster: result === 'missing' ? null : posterUrl,
    preload: isEnabled && result !== 'missing' ? 'none' : 'metadata',
    press,
    onPlaying: () => dispatch('playing'),
    onPosterLoad: () => setResult('loaded'),
    onPosterError: () => setResult('missing'),
  };
}
