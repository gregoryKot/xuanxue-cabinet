// Плеер записи сообщает о двух вещах (ADR-0206): первый кадр пошёл (и за сколько) и
// плеер окончательно сдался. Каждое — не чаще одного раза на показ плеера: перемотка,
// пауза и повторные запуски счёт не растят; «не открылось» — только после «пуск». Сбой самого отчёта молча глотается: цифра
// не стоит сорванного просмотра.
import { useEffect, useState } from 'react';
import type { PlaybackSender } from '../api/playbackReport';
import { useLatest } from '../hooks/useLatest';
import type { VideoFailure } from './videoRecoveryRules';

export interface PlaybackReporter {
  /** Событие `play`: первое нажатие «пуск» начинает отсчёт, следующее — снимает паузу. */
  play(): void;
  /** Пауза: время ожидания человека в замер не входит. */
  pause(): void;
  /** Вкладка ушла в фон: autoRecover там ничего не качает, время не считаем. */
  hidden(): void;
  /** Вкладка вернулась. */
  visible(): void;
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
  // Копим только «активное» время: от пуска без паузы и без ухода в фон. Иначе среднее
  // шумит привычками людей, а не сетью.
  let isWaiting = false;
  let isPaused = false;
  let isHidden = false;
  let activeSince: number | null = null;
  let activeMs = 0;
  let hasStarted = false;
  let hasFailed = false;

  function sync(): void {
    const shouldRun = isWaiting && !isPaused && !isHidden;
    if (shouldRun && activeSince === null) activeSince = now();
    if (!shouldRun && activeSince !== null) {
      activeMs += now() - activeSince;
      activeSince = null;
    }
  }

  function report(event: Parameters<PlaybackSender>[0]): void {
    // `then` ловит и синхронный сбой отправителя, и отказ сети.
    Promise.resolve()
      .then(() => send(event))
      .catch(() => undefined);
  }

  return {
    play() {
      if (hasStarted) return;
      isWaiting = true;
      isPaused = false;
      sync();
    },
    pause() {
      isPaused = true;
      sync();
    },
    hidden() {
      isHidden = true;
      sync();
    },
    visible() {
      isHidden = false;
      sync();
    },
    playing() {
      if (hasStarted) return;
      hasStarted = true;
      const wasRequested = isWaiting;
      isWaiting = false;
      sync();
      report({ kind: 'started', firstFrameMs: wasRequested ? Math.round(activeMs) : 0 });
    },
    failed() {
      // Отказ предзагрузки без «пуска» и обрыв после старта — не «видео не открылось»:
      // число сравнивают с числом запусков.
      if (hasFailed || !isWaiting) return;
      hasFailed = true;
      // Если человек нажмёт «Загрузить снова», время считается заново с его нажатия.
      isWaiting = false;
      sync();
      activeMs = 0;
      report({ kind: 'failed' });
    },
  };
}

/** Для плеера: `send` не задан — отчётов нет (видео вопросов и ответов экзамена). */
export function usePlaybackReport(
  send: PlaybackSender | undefined,
  failure: VideoFailure | null,
): Pick<PlaybackReporter, 'play' | 'pause' | 'playing'> {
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
  useEffect(() => {
    function handleVisibility(): void {
      if (document.hidden) reporter.hidden();
      else reporter.visible();
    }
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [reporter]);
  return reporter;
}
