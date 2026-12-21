// Плеер записи сообщает о двух вещах (ADR-0205): первый кадр пошёл (и за сколько) и
// плеер окончательно сдался. Каждое — не чаще одного раза на показ плеера: перемотка,
// пауза и повторные запуски счёт не растят. Сбой самого отчёта молча глотается: цифра
// не стоит сорванного просмотра.
import { useEffect, useState } from 'react';
import type { PlaybackSender } from '../api/playbackReport';
import { useLatest } from '../hooks/useLatest';
import type { VideoFailure } from './videoRecoveryRules';

export interface PlaybackReporter {
  /** Человек нажал «пуск» (событие `play`): отсюда меряем время до первого кадра. */
  play(): void;
  /** Пошёл первый кадр (событие `playing`). */
  playing(): void;
  /** Плеер сдался — плашка отказа. */
  failed(): void;
}

/** Чистая часть: часы приходят параметром, поэтому тест не зависит от `performance`. */
export function createPlaybackReporter(
  send: PlaybackSender,
  now: () => number,
): PlaybackReporter {
  let playRequestedAt: number | null = null;
  let hasStarted = false;
  let hasFailed = false;

  function report(event: Parameters<PlaybackSender>[0]): void {
    // `then` ловит и синхронный сбой отправителя, и отказ сети.
    Promise.resolve()
      .then(() => send(event))
      .catch(() => undefined);
  }

  return {
    play() {
      playRequestedAt ??= now();
    },
    playing() {
      if (hasStarted) return;
      hasStarted = true;
      const playingAt = now();
      const firstFrameMs = Math.round(playingAt - (playRequestedAt ?? playingAt));
      report({ kind: 'started', firstFrameMs });
    },
    failed() {
      if (hasFailed) return;
      hasFailed = true;
      // Если человек нажмёт «Загрузить снова», время считается заново с его нажатия.
      playRequestedAt = null;
      report({ kind: 'failed' });
    },
  };
}

/** Для плеера: `send` не задан — отчётов нет (видео вопросов и ответов экзамена). */
export function usePlaybackReport(
  send: PlaybackSender | undefined,
  failure: VideoFailure | null,
): Pick<PlaybackReporter, 'play' | 'playing'> {
  const sendRef = useLatest(send);
  const [reporter] = useState(() =>
    createPlaybackReporter(
      (event) => Promise.resolve(sendRef.current?.(event)),
      () => performance.now(),
    ),
  );
  useEffect(() => {
    if (failure) reporter.failed();
  }, [failure, reporter]);
  return reporter;
}
