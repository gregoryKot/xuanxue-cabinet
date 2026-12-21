// Панель плеера (ADR-0208, шаг 13): кнопки центра, время, автоскрытие, тексты
// ожидания и «На весь экран». Видео подделано (test-support/fakeVideoElement).
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  emitVideo,
  stubVideo,
  type FakeVideoState,
} from '../test-support/fakeVideoElement';
import PlayerChrome, {
  BACK_LABEL,
  FORWARD_LABEL,
  FULLSCREEN_EXIT_LABEL,
  FULLSCREEN_LABEL,
  PAUSE_LABEL,
  RESTART_LABEL,
  RESUME_LABEL,
} from './PlayerChrome';
import { AUTO_HIDE_MS } from './playerVisibility';
import { SCRUB_LABEL } from './ScrubBar';
import { SLOW_TEXT, STALL_LOADING_MS, STALL_SLOW_MS } from './useStallLevel';

interface Harness {
  video: HTMLVideoElement;
  state: FakeVideoState;
  container: HTMLElement;
  onReady: ReturnType<typeof vi.fn>;
  unmount: () => void;
}

function Wrap({ onReady }: { onReady: (isReady: boolean) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  return (
    <div ref={containerRef} data-testid="container">
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <video ref={videoRef} />
      <PlayerChrome videoRef={videoRef} containerRef={containerRef} onReady={onReady} />
    </div>
  );
}

function setup(initial: Partial<FakeVideoState> = {}): Harness {
  const onReady = vi.fn();
  const view = render(<Wrap onReady={onReady} />);
  const video = view.container.querySelector('video') as HTMLVideoElement;
  const state = stubVideo(video, { duration: 3480, ...initial });
  emitVideo(video, 'durationchange');
  return {
    video,
    state,
    container: screen.getByTestId('container'),
    onReady,
    unmount: view.unmount,
  };
}

function chromeOf(container: HTMLElement): HTMLElement {
  return container.querySelector('.xuanxue-player-chrome') as HTMLElement;
}

function advance(ms: number): void {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function setFullscreenSupport(requestFullscreen: (() => Promise<void>) | undefined) {
  Object.defineProperty(Element.prototype, 'requestFullscreen', {
    configurable: true,
    value: requestFullscreen,
  });
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  setFullscreenSupport(undefined);
});

describe('PlayerChrome: кнопки', () => {
  it('на паузе: три кнопки центра с подписями, Tab идёт по порядку', () => {
    setup();

    const names = screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'));

    expect(names).toEqual([BACK_LABEL, RESUME_LABEL, FORWARD_LABEL]);
    expect(BACK_LABEL).toBe('Назад на 10 секунд');
    expect(FORWARD_LABEL).toBe('Вперёд на 10 секунд');
  });

  it('«Смотреть» запускает видео, а во время игры кнопка называется «Пауза»', () => {
    const { video, state } = setup();

    fireEvent.click(screen.getByRole('button', { name: RESUME_LABEL }));
    emitVideo(video, 'play');
    expect(state.paused).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: PAUSE_LABEL }));
    emitVideo(video, 'pause');

    expect(state.paused).toBe(true);
    expect(screen.getByRole('button', { name: RESUME_LABEL })).toBeInTheDocument();
  });

  it('«−10 с» и «+10 с» двигают место и не выходят за границы записи', () => {
    const { state } = setup({ currentTime: 5 });

    fireEvent.click(screen.getByRole('button', { name: BACK_LABEL }));
    expect(state.currentTime).toBe(0);
    state.currentTime = 3475;
    fireEvent.click(screen.getByRole('button', { name: FORWARD_LABEL }));
    expect(state.currentTime).toBe(3480);
    state.currentTime = 100;
    fireEvent.click(screen.getByRole('button', { name: FORWARD_LABEL }));

    expect(state.currentTime).toBe(110);
  });

  it('конец записи: «Смотреть сначала» возвращает на ноль и запускает', () => {
    const { video, state } = setup({ paused: true, ended: true, currentTime: 3480 });
    emitVideo(video, 'ended');

    fireEvent.click(screen.getByRole('button', { name: RESTART_LABEL }));

    expect(state.currentTime).toBe(0);
    expect(state.paused).toBe(false);
  });

  it('время: «23:10 / 58:00», а при длительности больше часа — «1:02:07 / 1:28:00»', () => {
    const { video, state } = setup({ currentTime: 1390 });
    emitVideo(video, 'timeupdate');
    expect(screen.getByText('23:10 / 58:00')).toBeInTheDocument();

    state.duration = 5280;
    state.currentTime = 3727;
    emitVideo(video, 'timeupdate');

    expect(screen.getByText('1:02:07 / 1:28:00')).toBeInTheDocument();
  });

  it('длительность неизвестна — «—», а не NaN', () => {
    setup({ duration: Number.NaN });

    expect(screen.getByText('0:00 / —')).toBeInTheDocument();
  });

  it('onReady(true) при монтировании и onReady(false) при уходе', () => {
    const { onReady, unmount } = setup();
    expect(onReady).toHaveBeenLastCalledWith(true);

    unmount();

    expect(onReady).toHaveBeenLastCalledWith(false);
  });
});

describe('PlayerChrome: автоскрытие', () => {
  function startPlaying(h: Harness): void {
    h.state.paused = false;
    emitVideo(h.video, 'play');
  }

  it('во время игры прячется через 3 с, но остаётся в дереве и в порядке Tab', () => {
    const h = setup();
    startPlaying(h);
    expect(chromeOf(h.container)).toHaveAttribute('data-visible', 'true');

    advance(AUTO_HIDE_MS);

    expect(chromeOf(h.container)).toHaveAttribute('data-visible', 'false');
    expect(screen.getByRole('button', { name: PAUSE_LABEL })).toBeInTheDocument();
  });

  it('на паузе не прячется', () => {
    const h = setup();

    advance(AUTO_HIDE_MS * 2);

    expect(chromeOf(h.container)).toHaveAttribute('data-visible', 'true');
  });

  it('тап по видео показывает скрытую панель, паузу не ставит, второй тап прячет', () => {
    const h = setup();
    startPlaying(h);
    advance(AUTO_HIDE_MS);
    const surface = h.container.querySelector('.xuanxue-player-surface') as HTMLElement;

    fireEvent.click(surface);
    expect(chromeOf(h.container)).toHaveAttribute('data-visible', 'true');
    expect(h.state.paused).toBe(false);
    fireEvent.click(surface);

    expect(chromeOf(h.container)).toHaveAttribute('data-visible', 'false');
    expect(h.state.paused).toBe(false);
  });

  it('нажатие на панель продлевает показ ещё на 3 с', () => {
    const h = setup();
    startPlaying(h);
    advance(AUTO_HIDE_MS - 100);

    fireEvent.pointerDown(screen.getByRole('button', { name: PAUSE_LABEL }));
    advance(AUTO_HIDE_MS - 100);
    expect(chromeOf(h.container)).toHaveAttribute('data-visible', 'true');
    advance(100);

    expect(chromeOf(h.container)).toHaveAttribute('data-visible', 'false');
  });

  it('фокус внутри панели держит её видимой, уход фокуса наружу — нет, внутрь — да', () => {
    const h = setup();
    startPlaying(h);
    const pause = screen.getByRole('button', { name: PAUSE_LABEL });

    fireEvent.focus(pause);
    advance(AUTO_HIDE_MS * 2);
    expect(chromeOf(h.container)).toHaveAttribute('data-visible', 'true');
    fireEvent.blur(pause, {
      relatedTarget: screen.getByRole('button', { name: BACK_LABEL }),
    });
    expect(chromeOf(h.container)).toHaveAttribute('data-visible', 'true');
    fireEvent.blur(pause, { relatedTarget: document.body });

    expect(chromeOf(h.container)).toHaveAttribute('data-visible', 'false');
  });

  it('мышь над плеером держит панель, касание пальцем — нет', () => {
    const h = setup();
    startPlaying(h);
    const chrome = chromeOf(h.container);

    fireEvent.pointerEnter(chrome, { pointerType: 'touch' });
    advance(AUTO_HIDE_MS);
    expect(chrome).toHaveAttribute('data-visible', 'false');
    fireEvent.pointerEnter(chrome, { pointerType: 'mouse' });
    advance(AUTO_HIDE_MS);
    expect(chrome).toHaveAttribute('data-visible', 'true');
    fireEvent.pointerLeave(chrome, { pointerType: 'mouse' });
    fireEvent.pointerMove(chrome, { pointerType: 'mouse' });
    advance(AUTO_HIDE_MS);

    expect(chrome).toHaveAttribute('data-visible', 'false');
  });

  it('ожидание данных возвращает панель, пока видео ждёт', () => {
    const h = setup();
    startPlaying(h);
    advance(AUTO_HIDE_MS);

    emitVideo(h.video, 'waiting');

    expect(chromeOf(h.container)).toHaveAttribute('data-visible', 'true');
  });
});

describe('PlayerChrome: ожидание данных', () => {
  it('короткая заминка молчит, потом «Загружаем…», потом про медленный интернет', () => {
    const { video, state } = setup({ paused: false });
    const status = screen.getByRole('status');

    emitVideo(video, 'waiting');
    advance(STALL_LOADING_MS - 1);
    expect(status).toHaveTextContent('');
    advance(1);
    expect(status).toHaveTextContent('Загружаем…');
    advance(STALL_SLOW_MS);
    expect(status).toHaveTextContent(SLOW_TEXT);
    expect(SLOW_TEXT).toBe('Интернет медленный, видео догружается');
    state.currentTime = 3;
    emitVideo(video, 'playing');

    expect(status).toHaveTextContent('');
    expect(screen.getAllByRole('status')).toHaveLength(1);
  });
});

describe('PlayerChrome: на весь экран', () => {
  it('нет ни requestFullscreen, ни webkitEnterFullscreen — кнопки нет', () => {
    setup();

    expect(screen.queryByRole('button', { name: FULLSCREEN_LABEL })).toBeNull();
  });

  it('requestFullscreen у контейнера: нажатие вызывает его, значок меняется на «Свернуть»', () => {
    const request = vi.fn(() => Promise.resolve());
    setFullscreenSupport(request);
    const { container } = setup();

    fireEvent.click(screen.getByRole('button', { name: FULLSCREEN_LABEL }));
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.contexts[0]).toBe(container);
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => container,
    });
    act(() => {
      document.dispatchEvent(new Event('fullscreenchange'));
    });
    const exit = vi.fn(() => Promise.resolve());
    document.exitFullscreen = exit;
    fireEvent.click(screen.getByRole('button', { name: FULLSCREEN_EXIT_LABEL }));

    expect(exit).toHaveBeenCalledTimes(1);
    Reflect.deleteProperty(document, 'fullscreenElement');
  });

  it('iPhone: у контейнера нет requestFullscreen — системный плеер видео', () => {
    const enter = vi.fn();
    Object.defineProperty(HTMLVideoElement.prototype, 'webkitEnterFullscreen', {
      configurable: true,
      value: enter,
    });
    setup();

    fireEvent.click(screen.getByRole('button', { name: FULLSCREEN_LABEL }));

    expect(enter).toHaveBeenCalledTimes(1);
    Reflect.deleteProperty(HTMLVideoElement.prototype, 'webkitEnterFullscreen');
  });

  it('отказ requestFullscreen уходит в системный плеер, а его отказ молчит', async () => {
    const enter = vi.fn(() => {
      throw new Error('нет метаданных');
    });
    Object.defineProperty(HTMLVideoElement.prototype, 'webkitEnterFullscreen', {
      configurable: true,
      value: enter,
    });
    setFullscreenSupport(() => Promise.reject(new Error('запрещено')));
    vi.useRealTimers();
    setup();

    fireEvent.click(screen.getByRole('button', { name: FULLSCREEN_LABEL }));
    await vi.waitFor(() => expect(enter).toHaveBeenCalledTimes(1));

    Reflect.deleteProperty(HTMLVideoElement.prototype, 'webkitEnterFullscreen');
  });
});

describe('PlayerChrome: шкала', () => {
  it('порядок Tab: −10, пуск, +10, шкала, весь экран; тап-поверхность вне порядка', () => {
    setFullscreenSupport(() => Promise.resolve());
    const { container } = setup();

    const tabbable = [
      ...container.querySelectorAll<HTMLElement>('button, [role="slider"]'),
    ]
      .filter((element) => element.tabIndex >= 0)
      .map((element) => element.getAttribute('aria-label'));

    expect(tabbable).toEqual([
      BACK_LABEL,
      RESUME_LABEL,
      FORWARD_LABEL,
      SCRUB_LABEL,
      FULLSCREEN_LABEL,
    ]);
  });

  it('стрелка на шкале перематывает видео на 5 с', () => {
    const { state } = setup({ currentTime: 100 });

    fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowRight' });

    expect(state.currentTime).toBe(105);
  });

  it('палец на шкале держит панель видимой, а после отпускания отсчёт идёт заново', () => {
    HTMLElement.prototype.setPointerCapture = vi.fn();
    const h = setup();
    h.state.paused = false;
    emitVideo(h.video, 'play');
    const slider = screen.getByRole('slider');
    slider.getBoundingClientRect = () => ({ left: 0, width: 300 }) as DOMRect;

    fireEvent.pointerDown(slider, { clientX: 150, pointerId: 1, isPrimary: true });
    advance(AUTO_HIDE_MS * 2);
    expect(chromeOf(h.container)).toHaveAttribute('data-visible', 'true');
    fireEvent.pointerUp(slider, { clientX: 150, pointerId: 1, isPrimary: true });
    advance(AUTO_HIDE_MS);

    expect(chromeOf(h.container)).toHaveAttribute('data-visible', 'false');
    expect(h.state.currentTime).toBe(1740);
  });

  it('самое длинное время «1:02:07 / 1:28:00» укладывается в ширину 328 px', () => {
    // Ширина плеера на телефоне 360 px — 328 px; в строке рядом кнопка 44 px и
    // отступы по 12 px. Знак цифры в 15 px при tabular-nums — не шире 0,62 em.
    const longest = '10:59:59 / 10:59:59';
    const glyphPx = 15 * 0.62;
    const free = 328 - 2 * 12 - 44;

    expect(longest.length * glyphPx).toBeLessThan(free);
    expect('1:02:07 / 1:28:00'.length).toBeLessThanOrEqual(longest.length);
  });
});
