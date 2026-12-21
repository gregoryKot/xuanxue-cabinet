// Прогресс по байтам сквозь прогон и шаг «уходит на сервер»: события XHR из
// транспорта доходят до состояния экрана, оценка времени считается по явным
// часам, повтор части не роняет процент ниже принятого. Сеть — фейковый
// транспорт, часы — подставленные `nowMs`.
import { describe, expect, it, vi } from 'vitest';
import { fakeSessionUpTo, makeFakeTransport } from '../test-support/fakeVideoTransport';
import { beginVideoUpload } from './beginVideoUpload';
import { uploadPercent } from './uploadProgressText';
import { IDLE_VIDEO_UPLOAD_STATE, type VideoUploadState } from './videoUploadState';
import { runVideoUpload } from './videoUploadRunner';
import type { VideoUploadTransport } from './videoUploadTypes';

const FILE = new File([new Uint8Array(20)], 'form.mp4', { type: 'video/mp4' });
const SECOND = 1000;

function trackState() {
  const states: VideoUploadState[] = [];
  let current: VideoUploadState = IDLE_VIDEO_UPLOAD_STATE;
  const setState = (
    next: VideoUploadState | ((prev: VideoUploadState) => VideoUploadState),
  ) => {
    current = typeof next === 'function' ? next(current) : next;
    states.push(current);
  };
  return { states, setState };
}

function begin(transport: VideoUploadTransport<{ id: string }>, nowMs: () => number) {
  const { states, setState } = trackState();
  const done = new Promise<void>((resolve) => {
    beginVideoUpload({
      prepared: FILE,
      transport,
      signal: new AbortController().signal,
      isCancelled: () => false,
      waitForResume: () => Promise.resolve(),
      setState,
      onDone: () => resolve(),
      maxBytes: 100,
      tooLargeMessage: 'большой',
      nowMs,
      // captureVideoPoster в jsdom молча вернёт null, видео завершится без кадра.
    });
  });
  return { states, done };
}

describe('прогресс по байтам', () => {
  it('байты «в полёте» из транспорта попадают в состояние, принятые части — в confirmedBytes', async () => {
    const transport = makeFakeTransport({
      uploadPart: (_id, part, _body, request) => {
        request.onUploadProgress?.(5);
        return Promise.resolve(fakeSessionUpTo(part));
      },
    });
    const { states, done } = begin(transport, () => 0);
    await done;

    const inFlight = states.find((state) => state.inFlightBytes === 5);
    expect(inFlight?.confirmedBytes).toBe(0);
    expect(inFlight?.totalBytes).toBe(20);
    expect(uploadPercent(inFlight ?? IDLE_VIDEO_UPLOAD_STATE)).toBe(25);
    const afterFirstPart = states.find((state) => state.sentParts === 1);
    expect(afterFirstPart?.confirmedBytes).toBe(8);
    expect(afterFirstPart?.inFlightBytes).toBe(0);
  });

  it('оценка времени появляется после 5 секунд равномерной отправки по явным часам', async () => {
    let clock = 0;
    const transport = makeFakeTransport({
      uploadPart: (_id, part, _body, request) => {
        for (let step = 1; step <= 4; step += 1) {
          clock += 2 * SECOND;
          request.onUploadProgress?.(step * 2);
        }
        return Promise.resolve(fakeSessionUpTo(part));
      },
    });
    const { states, done } = begin(transport, () => clock);
    await done;

    const withEta = states.filter((state) => state.etaSeconds !== null);
    expect(withEta.length).toBeGreaterThan(0);
    expect(states[1]?.etaSeconds ?? null).toBeNull();
    for (const state of withEta) {
      expect(Number.isFinite(state.etaSeconds)).toBe(true);
      expect(state.etaSeconds).toBeGreaterThan(0);
    }
  });

  it('повтор части: процент падает к принятому, а не к нулю', async () => {
    let attempt = 0;
    const transport = makeFakeTransport({
      uploadPart: (_id, part, _body, request) => {
        if (part === 2 && attempt === 0) {
          attempt += 1;
          request.onUploadProgress?.(6);
          return Promise.reject(new Error('сеть'));
        }
        request.onUploadProgress?.(2);
        return Promise.resolve(fakeSessionUpTo(part));
      },
    });
    const { states, done } = begin(transport, () => 0);
    await done;

    const afterRetryStart = states.filter((state) => state.confirmedBytes === 8);
    const percents = afterRetryStart.map((state) => uploadPercent(state));
    expect(Math.min(...percents)).toBeGreaterThanOrEqual(40);
    expect(transport.uploadPart).toHaveBeenCalledTimes(4);
  });
});

describe('прогон после отмены', () => {
  it('событие прогресса отменённой загрузки на экран не попадает', async () => {
    let cancelled = false;
    const onProgress = vi.fn();
    const transport = makeFakeTransport({
      uploadPart: (_id, part, _body, request) => {
        cancelled = true;
        request.onUploadProgress?.(3);
        return Promise.resolve(fakeSessionUpTo(part));
      },
    });

    await runVideoUpload({
      file: FILE,
      transport,
      signal: new AbortController().signal,
      isCancelled: () => cancelled,
      onProgress,
      waitForResume: () => Promise.resolve(),
      onFailed: vi.fn(),
      onDone: vi.fn(),
    });

    expect(onProgress).toHaveBeenCalledTimes(1); // только ответ старта
  });
});
