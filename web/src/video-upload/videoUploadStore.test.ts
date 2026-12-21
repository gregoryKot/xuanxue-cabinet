// Стор загрузок видео (ADR-0205) напрямую и через хук: загрузка переживает экран,
// onDone — один раз, запись не утекает. Сеть — фейковый транспорт.
import { act, renderHook, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANSWER_VIDEO_LIMITS, ANSWER_VIDEO_TOO_LARGE_MESSAGE } from '@xuanxue/shared';
import { ApiError } from '../api/http';
import {
  FAKE_UPLOAD_RESULT,
  fakeSessionUpTo,
  makeFakeTransport,
  type FakeUploadResult,
} from '../test-support/fakeVideoTransport';
import { startPendingVideoUpload } from '../test-support/startPendingVideoUpload';
import type { compressVideo } from './compressVideo';
import { useVideoUpload, type UseVideoUploadOptions } from './useVideoUpload';
import {
  cancelAllVideoUploads,
  cancelVideoUpload,
  discardVideoUpload,
  countVideoUploadEntries,
  getActiveVideoUploads,
  getVideoUploadState,
  hasActiveVideoUploads,
  resumeAllVideoUploads,
} from './videoUploadStore';

const file = () => new File([new Uint8Array(20)], 'a.mp4');

function renderUpload(
  options: Partial<UseVideoUploadOptions<FakeUploadResult>> = {},
  transport = makeFakeTransport(),
) {
  const onDone = vi.fn();
  const view = renderHook(() =>
    useVideoUpload<FakeUploadResult>({
      createTransport: () => transport,
      onDone,
      maxBytes: ANSWER_VIDEO_LIMITS.maxBytes,
      tooLargeMessage: ANSWER_VIDEO_TOO_LARGE_MESSAGE,
      sleep: () => new Promise(() => {}),
      canCompress: false,
      ...options,
    }),
  );
  return { ...view, onDone, transport };
}

function hangingTransport() {
  return makeFakeTransport({ start: () => new Promise(() => {}) });
}

describe('videoUploadStore — загрузка переживает экран', () => {
  it('экран ушёл посреди загрузки: onDone зовётся один раз, запись не копится', async () => {
    let finish!: () => void;
    const transport = makeFakeTransport({
      complete: () =>
        new Promise((resolve) => {
          finish = () => resolve(FAKE_UPLOAD_RESULT);
        }),
    });
    const { result, unmount, onDone } = renderUpload({}, transport);
    act(() => result.current.selectFile(file()));
    await waitFor(() => expect(transport.complete).toHaveBeenCalled());

    unmount();
    expect(hasActiveVideoUploads()).toBe(true);
    act(() => finish());

    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(onDone).toHaveBeenCalledWith(FAKE_UPLOAD_RESULT);
    // Ключ не задан: запись принадлежала одному экрану и ушла вместе с концом загрузки.
    expect(countVideoUploadEntries()).toBe(0);
  });

  it('вернулся на экран с тем же ключом — видит продолжение, а после конца — итог', async () => {
    const transport = makeFakeTransport({
      uploadPart: (_id, part) => Promise.resolve(fakeSessionUpTo(part)),
      complete: () => new Promise(() => {}),
    });
    const first = renderUpload({ uploadKey: 'lesson-recording:l1' }, transport);
    act(() => first.result.current.selectFile(file()));
    await waitFor(() => expect(transport.complete).toHaveBeenCalled());
    first.unmount();

    const second = renderUpload({ uploadKey: 'lesson-recording:l1' }, transport);

    expect(second.result.current.state.phase).toBe('uploading');
    expect(second.result.current.state.sentParts).toBe(3);
  });

  it('конец загрузки без экрана с явным ключом: вернувшийся экран видит done и сбрасывает', async () => {
    const first = renderUpload({ uploadKey: 'k1' });
    act(() => first.result.current.selectFile(file()));
    first.unmount();
    await waitFor(() => expect(getVideoUploadState('k1').phase).toBe('done'));

    // Итог не потерян: его получает экран, вернувшийся на ключ, а не прежний.
    expect(first.onDone).toHaveBeenCalledTimes(0);
    const second = renderUpload({ uploadKey: 'k1' });
    expect(second.result.current.state.phase).toBe('done');
    expect(second.result.current.fileName).toBe('a.mp4');
    expect(second.onDone).toHaveBeenCalledTimes(1);
    expect(second.onDone).toHaveBeenCalledWith(FAKE_UPLOAD_RESULT);
    second.unmount();

    // Экран увидел итог и ушёл — запись принята и убрана.
    expect(countVideoUploadEntries()).toBe(0);
  });

  it('две загрузки с разными ключами не делят состояние', () => {
    const a = renderUpload({ uploadKey: 'attempt-answer:a1:q1' }, hangingTransport());
    const b = renderUpload({ uploadKey: 'attempt-answer:a1:q2' });
    act(() => a.result.current.selectFile(file()));

    expect(a.result.current.state.phase).toBe('uploading');
    expect(b.result.current.state.phase).toBe('idle');
    expect(hasActiveVideoUploads('attempt-answer:a1:q1')).toBe(true);
    expect(hasActiveVideoUploads('attempt-answer:a1:q2')).toBe(false);
  });

  it('без явного ключа два экземпляра хука не делят загрузку', () => {
    const a = renderUpload({}, hangingTransport());
    const b = renderUpload();
    act(() => a.result.current.selectFile(file()));

    expect(b.result.current.state.phase).toBe('idle');
  });
});

describe('videoUploadStore — реестр не копит записи', () => {
  it('done + принятие: после размонтирования экрана реестр пуст', async () => {
    const { result, unmount } = renderUpload();
    act(() => result.current.selectFile(file()));
    await waitFor(() => expect(result.current.state.phase).toBe('done'));

    unmount();

    expect(countVideoUploadEntries()).toBe(0);
  });

  it('cancel + явный сброс: реестр пуст', () => {
    startPendingVideoUpload('k2');
    cancelVideoUpload('k2');
    expect(getVideoUploadState('k2').phase).toBe('cancelled');

    discardVideoUpload('k2');

    expect(countVideoUploadEntries()).toBe(0);
  });

  it('failed + reset хука: реестр пуст', async () => {
    const transport = makeFakeTransport({
      start: () => Promise.reject(new ApiError('Отказ.', 400, 'invalid_input')),
    });
    const { result } = renderUpload({ uploadKey: 'k3' }, transport);
    act(() => result.current.selectFile(file()));
    await waitFor(() => expect(result.current.state.phase).toBe('failed'));

    act(() => result.current.reset());

    expect(countVideoUploadEntries()).toBe(0);
    expect(result.current.state.phase).toBe('idle');
  });

  it('сброс и отмена несуществующего ключа ничего не делают', () => {
    discardVideoUpload('нет');
    cancelVideoUpload('нет');
    cancelAllVideoUploads();

    expect(countVideoUploadEntries()).toBe(0);
  });

  it('cancelAll обрывает все загрузки и чистит стор; поздний ответ запись не воскрешает', () => {
    startPendingVideoUpload('k4');
    startPendingVideoUpload('k5');
    expect(getActiveVideoUploads().map((item) => item.key)).toEqual(['k4', 'k5']);

    cancelAllVideoUploads();

    expect(countVideoUploadEntries()).toBe(0);
    expect(hasActiveVideoUploads()).toBe(false);
    expect(getActiveVideoUploads()).toEqual([]);
  });

  it('resumeAll снимает паузу у всех: без пауз ничего не меняет', () => {
    startPendingVideoUpload('k6');

    resumeAllVideoUploads();

    expect(getVideoUploadState('k6').phase).toBe('uploading');
  });
});

describe('videoUploadStore — список активных', () => {
  it('отдаёт подпись и адрес возврата; снимок стабилен между чтениями', () => {
    const { result } = renderUpload(
      { uploadKey: 'k7', label: 'Запись занятия', returnTo: '/lessons/l1' },
      hangingTransport(),
    );
    act(() => result.current.selectFile(file()));

    const list = getActiveVideoUploads();

    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      key: 'k7',
      label: 'Запись занятия',
      returnTo: '/lessons/l1',
    });
    expect(getActiveVideoUploads()).toBe(list);
  });
});

describe('videoUploadStore — поздние вести старого прогона', () => {
  beforeEach(() => {
    vi.stubGlobal('VideoEncoder', class {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('прогресс сжатия после сброса записи её не воскрешает', () => {
    let onProgress: ((fraction: number) => void) | undefined;
    const compress = vi.fn(
      (_file: File, options: { onProgress: (f: number) => void }) => {
        onProgress = options.onProgress;
        return new Promise<never>(() => {});
      },
    );
    const { result } = renderUpload({
      canCompress: true,
      uploadKey: 'k8',
      compress: compress as unknown as typeof compressVideo,
    });
    act(() => result.current.selectFile(new File([new Uint8Array(20)], 'a.mp4')));
    expect(getVideoUploadState('k8').phase).toBe('compressing');

    act(() => result.current.reset());
    act(() => onProgress?.(0.5));

    expect(countVideoUploadEntries()).toBe(0);
  });
});

describe('videoUploadStore — несколько экранов на один ключ', () => {
  it('запись остаётся, пока на ключ смотрит хоть один экран', async () => {
    const first = renderUpload({ uploadKey: 'k9' });
    const second = renderUpload({ uploadKey: 'k9' });
    act(() => first.result.current.selectFile(new File([new Uint8Array(20)], 'a.mp4')));
    await waitFor(() => expect(second.result.current.state.phase).toBe('done'));

    first.unmount();
    expect(countVideoUploadEntries()).toBe(1);

    second.unmount();
    expect(countVideoUploadEntries()).toBe(0);
  });
});

describe('videoUploadStore — итог с явным ключом', () => {
  it('итог получает самый свежий из смотрящих экранов, один раз', async () => {
    const first = renderUpload({ uploadKey: 'k10' });
    const second = renderUpload({ uploadKey: 'k10' });
    act(() => first.result.current.selectFile(file()));
    await waitFor(() => expect(getVideoUploadState('k10').phase).toBe('done'));

    expect(first.onDone).not.toHaveBeenCalled();
    expect(second.onDone).toHaveBeenCalledTimes(1);
  });

  it('отписка не последнего экрана оставляет итог тому, кто ещё смотрит', async () => {
    const first = renderUpload({ uploadKey: 'k11' });
    const second = renderUpload({ uploadKey: 'k11' });
    act(() => first.result.current.selectFile(file()));
    second.unmount();
    await waitFor(() => expect(getVideoUploadState('k11').phase).toBe('done'));

    expect(first.onDone).toHaveBeenCalledTimes(1);
  });

  it('упавшая загрузка ждёт вернувшегося экрана, а StrictMode её не стирает', async () => {
    const transport = makeFakeTransport({
      start: () => Promise.reject(new ApiError('Отказ.', 400, 'invalid_input')),
    });
    const first = renderUpload({ uploadKey: 'k12' }, transport);
    act(() => first.result.current.selectFile(file()));
    await waitFor(() => expect(getVideoUploadState('k12').phase).toBe('failed'));
    first.unmount();

    const returned = renderHook(
      () =>
        useVideoUpload<FakeUploadResult>({
          createTransport: () => transport,
          onDone: vi.fn(),
          maxBytes: ANSWER_VIDEO_LIMITS.maxBytes,
          tooLargeMessage: ANSWER_VIDEO_TOO_LARGE_MESSAGE,
          uploadKey: 'k12',
        }),
      { wrapper: StrictMode },
    );

    expect(returned.result.current.state.phase).toBe('failed');
    expect(countVideoUploadEntries()).toBe(1);
  });

  it('итог, отданный экрану в StrictMode, приходит один раз', async () => {
    const first = renderUpload({ uploadKey: 'k13' });
    act(() => first.result.current.selectFile(file()));
    first.unmount();
    await waitFor(() => expect(getVideoUploadState('k13').phase).toBe('done'));
    const onDone = vi.fn();

    renderHook(
      () =>
        useVideoUpload<FakeUploadResult>({
          createTransport: () => makeFakeTransport(),
          onDone,
          maxBytes: ANSWER_VIDEO_LIMITS.maxBytes,
          tooLargeMessage: ANSWER_VIDEO_TOO_LARGE_MESSAGE,
          uploadKey: 'k13',
        }),
      { wrapper: StrictMode },
    );

    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('после конца прогона запись не держит замыкания: отмена и пропуск ничего не ломают', async () => {
    const { result } = renderUpload({ uploadKey: 'k14' });
    act(() => result.current.selectFile(file()));
    await waitFor(() => expect(result.current.state.phase).toBe('done'));

    act(() => {
      result.current.cancel();
      result.current.resumeNow();
      result.current.skipCompression();
    });

    expect(result.current.state.phase).toBe('done');
  });
});
