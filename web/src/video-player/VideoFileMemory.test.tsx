// Память места в VideoFilePlayer (ADR-0208, шаг 14): кадр предлагает продолжить,
// запись идёт на паузе, сворачивании и уходе, досмотренное стирается.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VideoFilePlayer } from '../components/VideoFilePlayer';
import { emitVideo, stubVideo } from '../test-support/fakeVideoElement';
import {
  SAVE_INTERVAL_MS,
  hashRecordingKey,
  readPlace,
  savePlace,
} from './playbackMemory';
import { PLAY_LABEL } from './PlayerPoster';

const SRC = '/api/lesson-videos/abc';
const KEY = hashRecordingKey(SRC);
const HOUR = 3600;
const RESUME_AT = 1390;
const RESUME_LABEL = 'Продолжить с 23:10';

function setup(hasCover = true) {
  const view = render(<VideoFilePlayer src={SRC} size="full" hasCover={hasCover} />);
  const video = view.container.querySelector('video');
  if (!video) throw new Error('нет video');
  const state = stubVideo(video, { duration: HOUR });
  const play = vi.fn(() => Promise.resolve());
  video.play = play;
  return { ...view, video, state, play };
}

afterEach(() => vi.restoreAllMocks());

describe('кадр с запомненным местом', () => {
  it('две кнопки вместо одной; «Продолжить» перематывает и запускает в жесте', () => {
    savePlace(KEY, RESUME_AT, 1);
    const { state, play } = setup();

    expect(screen.queryByRole('button', { name: PLAY_LABEL })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: RESUME_LABEL }));

    expect(state.currentTime).toBe(RESUME_AT);
    expect(play).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'С начала' })).toBeInTheDocument();
  });

  it('до метаданных перемотка повторяется, если место осталось нулевым', () => {
    savePlace(KEY, RESUME_AT, 1);
    const { video, state } = setup();
    fireEvent.click(screen.getByRole('button', { name: RESUME_LABEL }));
    state.currentTime = 0;

    fireEvent(video, new Event('loadedmetadata'));

    expect(state.currentTime).toBe(RESUME_AT);
  });

  it('место, выставленное автопочинкой, не перебивается', () => {
    savePlace(KEY, RESUME_AT, 1);
    const { video, state } = setup();
    fireEvent.click(screen.getByRole('button', { name: RESUME_LABEL }));
    state.currentTime = 1500;

    fireEvent(video, new Event('loadedmetadata'));

    expect(state.currentTime).toBe(1500);
  });

  it('браузер, бросающий на перемотке до метаданных, запуск не ломает', () => {
    savePlace(KEY, RESUME_AT, 1);
    const { video, play } = setup();
    Object.defineProperty(video, 'currentTime', {
      configurable: true,
      get: () => 0,
      set: () => {
        throw new DOMException('no metadata', 'InvalidStateError');
      },
    });

    fireEvent.click(screen.getByRole('button', { name: RESUME_LABEL }));

    expect(play).toHaveBeenCalledTimes(1);
  });

  it('«С начала» стирает место, запускает с нуля и не перематывает', () => {
    savePlace(KEY, RESUME_AT, 1);
    const { state, play } = setup();

    fireEvent.click(screen.getByRole('button', { name: 'С начала' }));

    expect(readPlace(KEY)).toBeNull();
    expect(state.currentTime).toBe(0);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('«С начала» после несостоявшегося «Продолжить» не возвращает старое место', () => {
    savePlace(KEY, RESUME_AT, 1);
    const { video, state } = setup();
    fireEvent.click(screen.getByRole('button', { name: RESUME_LABEL }));
    expect(state.currentTime).toBe(RESUME_AT);
    // запуск не состоялся: кадр с двумя кнопками вернулся
    fireEvent(video, new Event('loadeddata'));

    fireEvent.click(screen.getByRole('button', { name: 'С начала' }));
    expect(state.currentTime).toBe(0);
    fireEvent(video, new Event('loadedmetadata'));

    expect(state.currentTime).toBe(0);
  });

  it('фокус с «С начала» уходит на видео, как и с «Продолжить»', () => {
    for (const name of ['С начала', RESUME_LABEL]) {
      savePlace(KEY, RESUME_AT, 1);
      const { video, unmount } = setup();
      const button = screen.getByRole('button', { name });
      button.focus();

      fireEvent.click(button);
      fireEvent.playing(video);

      expect(document.activeElement).toBe(video);
      unmount();
    }
  });

  it('при запуске обе кнопки на месте, повторные нажатия не дублируют запуск', () => {
    savePlace(KEY, RESUME_AT, 1);
    const { play } = setup();
    fireEvent.click(screen.getByRole('button', { name: RESUME_LABEL }));

    fireEvent.click(screen.getByRole('button', { name: RESUME_LABEL }));
    fireEvent.click(screen.getByRole('button', { name: 'С начала' }));

    expect(play).toHaveBeenCalledTimes(1);
    expect(readPlace(KEY)).toBe(RESUME_AT);
  });

  it('без запомненного места — прежняя одна кнопка', () => {
    setup();

    expect(screen.getByRole('button', { name: PLAY_LABEL })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'С начала' })).toBeNull();
  });

  it('без hasCover место не читается и не пишется', () => {
    savePlace(KEY, RESUME_AT, 1);
    const { video, state } = setup(false);
    state.currentTime = 2000;

    emitVideo(video, 'pause');

    expect(readPlace(KEY)).toBe(RESUME_AT);
    expect(screen.queryByRole('button', { name: 'С начала' })).toBeNull();
  });

  it('час длинного «1:23:10» помещается в подпись кнопки', () => {
    savePlace(KEY, 4990, 1);
    setup();

    expect(
      screen.getByRole('button', { name: 'Продолжить с 1:23:10' }),
    ).toBeInTheDocument();
  });
});

describe('запись места', () => {
  it('пауза пишет сразу; начало записи и короткие видео не пишутся', () => {
    const { video, state } = setup();

    state.currentTime = 5;
    emitVideo(video, 'pause');
    expect(readPlace(KEY)).toBeNull();

    state.currentTime = RESUME_AT;
    emitVideo(video, 'pause');
    expect(readPlace(KEY)).toBe(RESUME_AT);

    state.duration = 200;
    state.currentTime = 100;
    emitVideo(video, 'pause');
    expect(readPlace(KEY)).toBe(RESUME_AT);
  });

  it('timeupdate пишет не чаще раза в несколько секунд', () => {
    let now = 1_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    const { video, state } = setup();

    state.currentTime = 100;
    emitVideo(video, 'timeupdate');
    state.currentTime = 102;
    now += SAVE_INTERVAL_MS - 1;
    emitVideo(video, 'timeupdate');
    expect(readPlace(KEY)).toBe(100);

    state.currentTime = 106;
    now += 1;
    emitVideo(video, 'timeupdate');
    expect(readPlace(KEY)).toBe(106);
  });

  it('досмотрел — запись стирается; конец ended тоже', () => {
    savePlace(KEY, RESUME_AT, 1);
    const { video, state } = setup();

    state.currentTime = HOUR - 5;
    emitVideo(video, 'timeupdate');
    expect(readPlace(KEY)).toBeNull();

    savePlace(KEY, RESUME_AT, 2);
    state.currentTime = HOUR;
    emitVideo(video, 'ended');
    expect(readPlace(KEY)).toBeNull();
  });

  it('сворачивание вкладки и pagehide пишут сразу; видимая вкладка — нет', () => {
    const { state } = setup();
    state.currentTime = 700;
    const hidden = vi.spyOn(document, 'hidden', 'get');

    hidden.mockReturnValue(false);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(readPlace(KEY)).toBeNull();

    hidden.mockReturnValue(true);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(readPlace(KEY)).toBe(700);

    state.currentTime = 800;
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(readPlace(KEY)).toBe(800);
  });

  it('уход с экрана успевает записать место', () => {
    const { state, unmount } = setup();
    state.currentTime = 900;

    unmount();

    expect(readPlace(KEY)).toBe(900);
  });

  it('перезагрузка автопочинки (место 0, длительности нет) запись не затирает', () => {
    savePlace(KEY, RESUME_AT, 1);
    const { video, state } = setup();
    state.currentTime = 0;
    state.duration = Number.NaN;

    emitVideo(video, 'pause');

    expect(readPlace(KEY)).toBe(RESUME_AT);
  });

  it('хранилище недоступно — плеер работает без памяти', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    const { video, state } = setup();
    state.currentTime = 700;

    expect(() => emitVideo(video, 'pause')).not.toThrow();
    expect(screen.getByRole('button', { name: PLAY_LABEL })).toBeInTheDocument();
  });
});
