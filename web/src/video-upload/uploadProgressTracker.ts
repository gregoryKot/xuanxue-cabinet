// Что экран показывает по ходу отправки (ADR-0165): из событий прогресса
// собирает состояние, считает оценку времени и следит, чтобы оценка не висела,
// когда события замолчали. Вынесено из beginVideoUpload.ts (размер файла) и
// тестируется без DOM: состояние задаёт `setState`, время — `nowMs`.
import type { Dispatch, SetStateAction } from 'react';
import { formatEtaPhrase, UploadEtaEstimator } from './uploadEta';
import { uploadPercent } from './uploadProgressText';
import { IDLE_VIDEO_UPLOAD_STATE, type VideoUploadState } from './videoUploadState';
import type { VideoUploadProgressUpdate } from './videoUploadTypes';

// Сеть встала молча: ни ошибки, ни событий. Событие прогресса при живой отправке —
// несколько в секунду; тишина дольше этого — оценке верить нельзя, остаётся
// процент. Согласовано с порогом сброса окна в uploadEta.ts (10 секунд), иначе
// оценка исчезнет раньше, чем окно признает паузу.
export const PROGRESS_STALL_MS = 10_000;

interface TrackerParams {
  totalBytes: number;
  setState: Dispatch<SetStateAction<VideoUploadState>>;
  nowMs: () => number;
}

export interface ProgressTracker {
  update: (progress: VideoUploadProgressUpdate) => void;
  /** Пауза, завершение или отмена: сторожевой таймер снимается. */
  stop: () => void;
}

function etaKey(etaSeconds: number | null): string {
  const phrase = formatEtaPhrase(etaSeconds);
  return phrase ? `${phrase.isApproximate}${phrase.text}` : '';
}

/** Новое состояние — или прежний объект, если человек увидит то же самое:
 * целый процент, фразу оценки и фазу. Так 50 событий внутри одного процента
 * не перерисовывают экран 50 раз. */
function nextState(prev: VideoUploadState, next: VideoUploadState): VideoUploadState {
  const isSame =
    prev.phase === next.phase &&
    prev.sentParts === next.sentParts &&
    prev.partCount === next.partCount &&
    prev.totalBytes === next.totalBytes &&
    uploadPercent(prev) === uploadPercent(next) &&
    etaKey(prev.etaSeconds) === etaKey(next.etaSeconds);
  return isSame ? prev : next;
}

export function createProgressTracker(params: TrackerParams): ProgressTracker {
  const { totalBytes, setState, nowMs } = params;
  const eta = new UploadEtaEstimator();
  let watchdog: ReturnType<typeof setTimeout> | undefined;

  const stop = () => {
    clearTimeout(watchdog);
    watchdog = undefined;
  };

  const update = (progress: VideoUploadProgressUpdate) => {
    const confirmedBytes = Math.min(progress.sentParts * progress.partBytes, totalBytes);
    const sentBytes = confirmedBytes + progress.inFlightBytes;
    eta.add(nowMs(), sentBytes);
    const etaSeconds = eta.secondsLeft(totalBytes - sentBytes);
    stop();
    watchdog = setTimeout(() => {
      setState((prev) =>
        prev.phase === 'uploading' && prev.etaSeconds !== null
          ? { ...prev, etaSeconds: null }
          : prev,
      );
    }, PROGRESS_STALL_MS);
    setState((prev) => {
      const percent = uploadPercent({ confirmedBytes, ...progress, totalBytes });
      return nextState(prev, {
        ...IDLE_VIDEO_UPLOAD_STATE,
        ...progress,
        confirmedBytes,
        etaSeconds,
        peakPercent: Math.max(prev.peakPercent, percent),
        phase: 'uploading',
        totalBytes,
      });
    });
  };

  return { update, stop };
}
