// Показ прогресса (uploadProgressTracker.ts): без перерисовок на каждое событие,
// оценка гаснет при тишине, объявления идут по пику. Состояние — обычная
// переменная, таймеры — fake timers, часы — явные.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { progressAnnouncement } from './uploadProgressText';
import { createProgressTracker, PROGRESS_STALL_MS } from './uploadProgressTracker';
import { IDLE_VIDEO_UPLOAD_STATE, type VideoUploadState } from './videoUploadState';

const TOTAL = 1000;
const PART = 100;
const SECOND = 1000;

function setup(initial: Partial<VideoUploadState> = {}) {
  let clock = 0;
  const holder = {
    state: {
      ...IDLE_VIDEO_UPLOAD_STATE,
      phase: 'uploading' as const,
      totalBytes: TOTAL,
      ...initial,
    },
    writes: 0,
  };
  const setState = (
    next: VideoUploadState | ((prev: VideoUploadState) => VideoUploadState),
  ) => {
    holder.state = typeof next === 'function' ? next(holder.state) : next;
    holder.writes += 1;
  };
  const tracker = createProgressTracker({
    totalBytes: TOTAL,
    setState,
    nowMs: () => clock,
  });
  const send = (sentParts: number, inFlightBytes: number, atMs = clock) => {
    clock = atMs;
    tracker.update({ sentParts, partCount: 10, partBytes: PART, inFlightBytes });
  };
  return { holder, tracker, send };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('createProgressTracker — перерисовки', () => {
  it('50 событий внутри одного процента — состояние то же по ссылке', () => {
    const { holder, send } = setup();
    send(0, 0);
    const first = holder.state;
    for (let bytes = 1; bytes <= 9; bytes += 1) send(0, bytes / 10);

    expect(holder.state).toBe(first);
  });

  it('процент тот же, но появилась оценка — состояние новое', () => {
    const { holder, send } = setup();
    send(0, 0, 0);
    send(0, 0.1, 3 * SECOND);
    const before = holder.state;
    expect(before.etaSeconds).toBeNull();
    send(0, 0.2, 6 * SECOND);

    expect(holder.state).not.toBe(before);
    expect(holder.state.etaSeconds).not.toBeNull();
  });

  it('целый процент сменился — новое состояние', () => {
    const { holder, send } = setup();
    send(0, 0);
    const first = holder.state;
    send(0, 20);

    expect(holder.state).not.toBe(first);
    expect(holder.state.inFlightBytes).toBe(20);
  });
});

describe('createProgressTracker — тишина', () => {
  it('события замолчали дольше порога — оценка убрана, процент остался', () => {
    const { holder, send } = setup();
    for (let second = 0; second <= 8; second += 1) send(0, second * 10, second * SECOND);
    expect(holder.state.etaSeconds).not.toBeNull();

    vi.advanceTimersByTime(PROGRESS_STALL_MS);

    expect(holder.state.etaSeconds).toBeNull();
    expect(holder.state.inFlightBytes).toBe(80);
  });

  it('оценки не было (первые секунды) — тишина ничего не меняет', () => {
    const { holder, send } = setup();
    send(0, 10, 0);
    const before = holder.state;

    vi.advanceTimersByTime(PROGRESS_STALL_MS);

    expect(holder.state).toBe(before);
  });

  it('фаза уже не uploading (пауза) — тишина состояние не трогает', () => {
    const { holder, send } = setup();
    for (let second = 0; second <= 8; second += 1) send(0, second * 10, second * SECOND);
    holder.state = { ...holder.state, phase: 'waiting' };
    const before = holder.state;

    vi.advanceTimersByTime(PROGRESS_STALL_MS);

    expect(holder.state).toBe(before);
  });

  it('пока события идут, таймер перезапускается и оценка живёт', () => {
    const { holder, send } = setup();
    for (let second = 0; second <= 8; second += 1) send(0, second * 10, second * SECOND);
    vi.advanceTimersByTime(PROGRESS_STALL_MS - 1);
    send(0, 90, 9 * SECOND);
    vi.advanceTimersByTime(PROGRESS_STALL_MS - 1);

    expect(holder.state.etaSeconds).not.toBeNull();
  });

  it('stop() (пауза, конец, отмена) снимает таймер: ничего не меняется позже', () => {
    const { holder, tracker, send } = setup();
    for (let second = 0; second <= 8; second += 1) send(0, second * 10, second * SECOND);
    const before = holder.state;
    tracker.stop();
    vi.advanceTimersByTime(PROGRESS_STALL_MS * 3);

    expect(holder.state).toBe(before);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('createProgressTracker — объявления по пику', () => {
  const announced = (peaks: number[]) =>
    peaks
      .map((peak) => progressAnnouncement(peak))
      .filter((text, i, all) => text !== all[i - 1]);

  it('откат 76 → 74 → 76 не меняет объявление', () => {
    const { holder, send } = setup();
    const peaks: number[] = [];
    for (const bytes of [760, 740, 760]) {
      send(0, bytes);
      peaks.push(holder.state.peakPercent);
    }

    expect(peaks).toEqual([76, 76, 76]);
    expect(announced(peaks)).toHaveLength(1);
  });

  it('докачка с 60 % даёт ровно одно объявление «Загружено 50 %»', () => {
    const { holder, send } = setup();
    const peaks: number[] = [];
    for (const [parts, inFlight] of [
      [6, 0],
      [6, 50],
      [7, 0],
    ] as const) {
      send(parts, inFlight);
      peaks.push(holder.state.peakPercent);
    }

    expect(announced(peaks)).toEqual(['Загружено 50 %']);
  });

  it('повтор части не запускает круг заново; новая загрузка начинает с нуля', () => {
    const { holder, send } = setup();
    send(5, 80);
    send(5, 0);
    expect(holder.state.peakPercent).toBe(58);

    const fresh = setup();
    fresh.send(0, 0);
    expect(fresh.holder.state.peakPercent).toBe(0);
  });
});
