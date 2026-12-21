// Счётчики воспроизведения записи (ADR-0206), сторона плеера. Чистая часть — с
// подставными часами и отправителем; хук и плеер — через настоящие события `<video>`.
import { fireEvent, render, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { VideoPlaybackEvent } from '@xuanxue/shared';
import { createPlaybackReporter, usePlaybackReport } from './usePlaybackReport';
import { VideoFilePlayer } from './VideoFilePlayer';

function setup() {
  const sent: VideoPlaybackEvent[] = [];
  const clock = { now: 1000 };
  const reporter = createPlaybackReporter(
    (event) => {
      sent.push(event);
      return Promise.resolve();
    },
    () => clock.now,
  );
  return { sent, clock, reporter };
}

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('createPlaybackReporter', () => {
  it('«запись пошла» — один раз, время от первого «пуск» до первого кадра', async () => {
    const { sent, clock, reporter } = setup();

    reporter.play();
    clock.now = 1600;
    reporter.play(); // пауза и повторный пуск отсчёт не сбивают
    clock.now = 3200.4;
    reporter.playing();
    reporter.playing();
    await flush();

    expect(sent).toEqual([{ kind: 'started', firstFrameMs: 2200 }]);
  });

  it('кадр без события «пуск» — нулевое время, а не NaN', async () => {
    const { sent, reporter } = setup();

    reporter.playing();
    await flush();

    expect(sent).toEqual([{ kind: 'started', firstFrameMs: 0 }]);
  });

  it('сбой после «пуск» — один раз; «Загрузить снова» после него меряет время заново', async () => {
    const { sent, clock, reporter } = setup();

    reporter.play();
    reporter.failed();
    reporter.failed();
    clock.now = 5000;
    reporter.play();
    clock.now = 5700;
    reporter.playing();
    await flush();

    expect(sent).toEqual([{ kind: 'failed' }, { kind: 'started', firstFrameMs: 700 }]);
  });

  it('отказ без нажатия «пуск» и после первого кадра не отчитывается', async () => {
    const { sent, reporter } = setup();

    reporter.failed(); // предзагрузка метаданных сдалась сама
    reporter.play();
    reporter.playing();
    reporter.pause();
    reporter.play(); // пуск после старта отсчёт заново не начинает
    reporter.failed(); // связь оборвалась посреди просмотра
    await flush();

    expect(sent).toEqual([{ kind: 'started', firstFrameMs: 0 }]);
  });

  it('пауза и фоновая вкладка во время ожидания в замер не входят', async () => {
    const { sent, clock, reporter } = setup();

    reporter.play(); // 1000
    clock.now = 1500;
    reporter.pause(); // 500 активных
    clock.now = 301500;
    reporter.play(); // пять минут паузы не считаем
    clock.now = 302000;
    reporter.hidden(); // ещё 500
    clock.now = 600000;
    reporter.visible();
    clock.now = 600300;
    reporter.playing(); // ещё 300
    await flush();

    expect(sent).toEqual([{ kind: 'started', firstFrameMs: 1300 }]);
  });

  it('отказ сети и синхронный сбой отправителя не всплывают необработанной ошибкой', async () => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    const rejecting = createPlaybackReporter(
      () => Promise.reject(new Error('сеть')),
      () => 0,
    );
    const throwing = createPlaybackReporter(
      () => {
        throw new Error('сразу');
      },
      () => 0,
    );

    rejecting.playing();
    throwing.failed();
    await flush();
    process.off('unhandledRejection', unhandled);

    expect(unhandled).not.toHaveBeenCalled();
  });
});

describe('usePlaybackReport', () => {
  afterEach(() => vi.restoreAllMocks());

  it('часы — performance.now; сбой плеера уходит отчётом один раз, смена отправителя подхватывается', async () => {
    // React сам читает performance.now, поэтому очередь значений не годится.
    let nowMs = 100;
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs);
    const sendA = vi.fn(() => Promise.resolve());
    const sendB = vi.fn(() => Promise.resolve());
    const { result, rerender } = renderHook(
      ({ send, failure }) => usePlaybackReport(send, failure),
      {
        initialProps: { send: sendA, failure: null as 'network' | 'unsupported' | null },
      },
    );

    result.current.play();
    rerender({ send: sendB, failure: null });
    nowMs = 400;
    rerender({ send: sendB, failure: 'network' });
    rerender({ send: sendB, failure: 'network' });
    await flush();

    expect(sendA).not.toHaveBeenCalled();
    expect(sendB.mock.calls).toEqual([[{ kind: 'failed' }]]);
  });

  it('уход вкладки в фон и возврат останавливают и продолжают отсчёт', async () => {
    let nowMs = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs);
    const send = vi.fn(() => Promise.resolve());
    const { result } = renderHook(() => usePlaybackReport(send, null));
    const setHidden = (value: boolean): void => {
      Object.defineProperty(document, 'hidden', { value, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    };

    result.current.play();
    nowMs = 200;
    setHidden(true);
    nowMs = 9000;
    setHidden(false);
    nowMs = 9100;
    result.current.playing();
    await flush();

    expect(send).toHaveBeenCalledWith({ kind: 'started', firstFrameMs: 300 });
  });

  it('без отправителя ничего не отправляется и ничего не падает', async () => {
    const { result } = renderHook(() => usePlaybackReport(undefined, 'network'));

    expect(() => {
      result.current.play();
      result.current.playing();
    }).not.toThrow();
    await flush();
  });
});

describe('VideoFilePlayer — отчёты о воспроизведении', () => {
  it('нажатие «пуск» и первый кадр — один отчёт «запись пошла»', async () => {
    const send = vi.fn(() => Promise.resolve());
    const { container } = render(
      <VideoFilePlayer src="/api/x" size="full" reportPlayback={send} />,
    );
    const video = container.querySelector('video');
    if (!video) throw new Error('нет video');

    fireEvent.play(video);
    fireEvent.playing(video);
    fireEvent.playing(video);
    await flush();

    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({
      kind: 'started',
      firstFrameMs: expect.any(Number) as number,
    });
  });

  it('формат не открывается после «пуск» — один отчёт «не открылось»', async () => {
    const send = vi.fn(() => Promise.resolve());
    const { container } = render(
      <VideoFilePlayer src="/api/x" size="full" reportPlayback={send} />,
    );
    const video = container.querySelector('video');
    if (!video) throw new Error('нет video');
    Object.defineProperty(video, 'error', { value: { code: 4 }, configurable: true });
    video.load = vi.fn();

    fireEvent.play(video);
    fireEvent.error(video);
    fireEvent.error(video);
    await flush();

    expect(send.mock.calls).toEqual([[{ kind: 'failed' }]]);
  });

  it('пауза уходит в замер времени', async () => {
    const send = vi.fn(() => Promise.resolve());
    const { container } = render(
      <VideoFilePlayer src="/api/x" size="full" reportPlayback={send} />,
    );
    const video = container.querySelector('video');
    if (!video) throw new Error('нет video');

    fireEvent.play(video);
    fireEvent.pause(video);
    fireEvent.play(video);
    fireEvent.playing(video);
    await flush();

    expect(send).toHaveBeenCalledTimes(1);
  });
});
