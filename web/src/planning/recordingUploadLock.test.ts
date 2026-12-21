// Web Locks на загрузку записи: замок держится, пока загрузка идёт в сторе, и отпускается
// при любом конце; чужая вкладка по замку видна, своя — нет; без Web Locks всё прежнее.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { startPendingVideoUpload } from '../test-support/startPendingVideoUpload';
import { cancelVideoUpload } from '../video-upload/videoUploadStore';
import {
  holdUploadLock,
  isUploadRunningElsewhere,
  runningUploadId,
} from './recordingUploadLock';

interface FakeLocks {
  request: ReturnType<typeof vi.fn>;
  query: ReturnType<typeof vi.fn>;
  releases: string[];
}

/** Замки браузера: выдаёт замок следующим тактом (как настоящие) или отказывает. */
function stubLocks(isAvailable = true, otherTabHolds: string[] = []): FakeLocks {
  const releases: string[] = [];
  const request = vi.fn(
    (name: string, _options: unknown, callback: (lock: object | null) => unknown) => {
      queueMicrotask(() => {
        const result = callback(isAvailable ? { name } : null);
        void Promise.resolve(result).then(() => releases.push(name));
      });
      return Promise.resolve();
    },
  );
  const query = vi
    .fn()
    .mockResolvedValue({ held: otherTabHolds.map((name) => ({ name })) });
  vi.stubGlobal('navigator', { locks: { request, query } });
  return { request, query, releases };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('holdUploadLock', () => {
  it('держит замок по id загрузки, пока она идёт, и отпускает, когда кончилась', async () => {
    const locks = stubLocks();
    startPendingVideoUpload('k1');

    holdUploadLock('v1', 'k1');
    await flush();

    expect(locks.request).toHaveBeenCalledWith(
      'recording-upload:v1',
      { ifAvailable: true },
      expect.any(Function),
    );
    expect(runningUploadId('k1')).toBe('v1');
    expect(locks.releases).toEqual([]);

    cancelVideoUpload('k1');
    await flush();

    expect(locks.releases).toEqual(['recording-upload:v1']);
    expect(runningUploadId('k1')).toBeNull();
  });

  it('второй вызов для той же загрузки замок не просит заново', async () => {
    const locks = stubLocks();
    startPendingVideoUpload('k2');

    holdUploadLock('v2', 'k2');
    holdUploadLock('v2', 'k2');
    await flush();

    expect(locks.request).toHaveBeenCalledTimes(1);
    cancelVideoUpload('k2');
  });

  it('загрузка кончилась раньше, чем браузер выдал замок, — он отпускается сразу', async () => {
    const locks = stubLocks();
    startPendingVideoUpload('k3');

    holdUploadLock('v3', 'k3');
    cancelVideoUpload('k3');
    await flush();

    expect(locks.releases).toEqual(['recording-upload:v3']);
  });

  it('замок занят чужой вкладкой — своя не ждёт его и ничего не держит', async () => {
    const locks = stubLocks(false);
    startPendingVideoUpload('k4');

    holdUploadLock('v4', 'k4');
    await flush();

    expect(locks.releases).toEqual(['recording-upload:v4']);
    cancelVideoUpload('k4');
  });

  it('несколько загрузок в вкладке: каждая находится по своему ключу', () => {
    vi.stubGlobal('navigator', {});
    startPendingVideoUpload('k7');
    startPendingVideoUpload('k8');

    holdUploadLock('v7', 'k7');
    holdUploadLock('v8', 'k8');

    expect(runningUploadId('k8')).toBe('v8');
    expect(runningUploadId('k7')).toBe('v7');
    cancelVideoUpload('k7');
    cancelVideoUpload('k8');
  });

  it('без Web Locks реестр загрузок этой вкладки всё равно ведётся', () => {
    vi.stubGlobal('navigator', {});
    startPendingVideoUpload('k5');

    holdUploadLock('v5', 'k5');

    expect(runningUploadId('k5')).toBe('v5');
    cancelVideoUpload('k5');
    expect(runningUploadId('k5')).toBeNull();
  });
});

describe('isUploadRunningElsewhere', () => {
  it('замок по id держит другая вкладка — да', async () => {
    stubLocks(true, ['recording-upload:v9']);

    await expect(isUploadRunningElsewhere('v9')).resolves.toBe(true);
  });

  it('замка нет или он по другой загрузке — нет', async () => {
    stubLocks(true, ['recording-upload:other']);

    await expect(isUploadRunningElsewhere('v9')).resolves.toBe(false);
  });

  it('браузер не вернул список замков — нет', async () => {
    const locks = stubLocks();
    locks.query.mockResolvedValue({});

    await expect(isUploadRunningElsewhere('v9')).resolves.toBe(false);
  });

  it('свою загрузку считаем «не в другой вкладке», даже если замок виден', async () => {
    stubLocks(true, ['recording-upload:v6']);
    startPendingVideoUpload('k6');
    holdUploadLock('v6', 'k6');

    await expect(isUploadRunningElsewhere('v6')).resolves.toBe(false);
    cancelVideoUpload('k6');
  });

  it('без Web Locks — нет, прежнее поведение', async () => {
    vi.stubGlobal('navigator', {});

    await expect(isUploadRunningElsewhere('v9')).resolves.toBe(false);
  });
});
