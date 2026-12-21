// Запуск с кадра в VideoFilePlayer (ADR-0208): жест → play(), «Загружаем…»,
// возврат к кнопке при отказе, замер «до первого кадра» от нажатия.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VideoFilePlayer } from '../components/VideoFilePlayer';
import { LOADING_TEXT, PLAY_LABEL } from './PlayerPoster';

function setup(props: Partial<Parameters<typeof VideoFilePlayer>[0]> = {}) {
  const view = render(<VideoFilePlayer src="/api/x" size="full" hasCover {...props} />);
  const video = view.container.querySelector('video');
  if (!video) throw new Error('нет video');
  const play = vi.fn(() => Promise.resolve());
  video.play = play;
  return { ...view, video, play };
}

afterEach(() => vi.restoreAllMocks());

describe('VideoFilePlayer с кадром', () => {
  it('до нажатия: кнопка, нет нативных элементов управления, preload=none', () => {
    const { video, play } = setup();

    expect(screen.getByRole('button', { name: PLAY_LABEL })).toBeInTheDocument();
    expect(video).not.toHaveAttribute('controls');
    expect(video).toHaveAttribute('preload', 'none');
    expect(video).not.toHaveAttribute('poster');
    expect(play).not.toHaveBeenCalled();
  });

  it('кадр не загрузился — прежний preload=metadata, кнопка та же', () => {
    const { container, video } = setup();
    const img = container.querySelector('img');
    if (!img) throw new Error('нет кадра');

    fireEvent.error(img);

    expect(container.querySelector('img')).toBeNull();
    expect(video).toHaveAttribute('preload', 'metadata');
    expect(screen.getByRole('button', { name: PLAY_LABEL })).toBeInTheDocument();
  });

  it('кадр загрузился — preload остаётся none', () => {
    const { container, video } = setup();
    const img = container.querySelector('img');
    if (!img) throw new Error('нет кадра');

    fireEvent.load(img);

    expect(video).toHaveAttribute('preload', 'none');
  });

  it('кадра нет (poster=null) — сразу metadata и тёмная сцена', () => {
    const { container, video } = setup({ poster: null });

    expect(container.querySelector('img')).toBeNull();
    expect(video).toHaveAttribute('preload', 'metadata');
  });

  it('нажатие: play() в самом обработчике, «Загружаем…», повторное нажатие не дублирует', () => {
    const { play } = setup();
    const button = screen.getByRole('button', { name: PLAY_LABEL });

    fireEvent.click(button);
    fireEvent.click(button);

    expect(play).toHaveBeenCalledTimes(1);
    expect(screen.getByText(LOADING_TEXT)).toBeInTheDocument();
  });

  it('первое playing убирает кадр и включает нативные controls', () => {
    const { video, container } = setup();
    fireEvent.click(screen.getByRole('button', { name: PLAY_LABEL }));

    fireEvent.playing(video);

    expect(screen.queryByRole('button', { name: PLAY_LABEL })).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(video).toHaveAttribute('controls');
  });

  it('play() отклонён — снова кадр с кнопкой, без вечной загрузки', async () => {
    const { play } = setup();
    play.mockRejectedValueOnce(new DOMException('no gesture', 'NotAllowedError'));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: PLAY_LABEL }));
      await Promise.resolve();
    });

    expect(screen.queryByText(LOADING_TEXT)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: PLAY_LABEL }));
    expect(play).toHaveBeenCalledTimes(2);
  });

  it('без hasCover плеер прежний: нативные controls, preload=metadata, кнопки нет', () => {
    const { video } = setup({ hasCover: false });

    expect(video).toHaveAttribute('controls');
    expect(video).toHaveAttribute('preload', 'metadata');
    expect(video).toHaveAttribute('poster', '/api/x/poster');
    expect(screen.queryByRole('button', { name: PLAY_LABEL })).toBeNull();
  });

  it('AbortError от перезагрузки не сбрасывает «Загружаем…»', async () => {
    const { play, video } = setup();
    play.mockRejectedValueOnce(new DOMException('load', 'AbortError'));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: PLAY_LABEL }));
      await Promise.resolve();
    });

    expect(screen.getByText(LOADING_TEXT)).toBeInTheDocument();
    // Видео догрузилось и играет по команде восстановления: подпись остаётся.
    Object.defineProperty(video, 'paused', { value: false, configurable: true });
    fireEvent(video, new Event('loadeddata'));
    expect(screen.getByText(LOADING_TEXT)).toBeInTheDocument();
    // Видео догрузилось, а запуск после перезагрузки отказан: кнопка вернётся.
    Object.defineProperty(video, 'paused', { value: true, configurable: true });
    fireEvent(video, new Event('loadeddata'));
    expect(screen.queryByText(LOADING_TEXT)).toBeNull();
  });

  it('отказ плеера: плашка есть, кнопки сцены под ней нет', () => {
    const { video } = setup();
    fireEvent.click(screen.getByRole('button', { name: PLAY_LABEL }));
    Object.defineProperty(video, 'error', { value: { code: 4 } });

    fireEvent.error(video);
    fireEvent.error(video);

    expect(screen.queryByRole('button', { name: PLAY_LABEL })).toBeNull();
    expect(screen.getByRole('link', { name: 'Скачать' })).toBeInTheDocument();
  });

  it('фокус с кнопки уходит на видео, когда оно пошло', () => {
    const { video } = setup();
    const button = screen.getByRole('button', { name: PLAY_LABEL });
    button.focus();
    fireEvent.click(button);

    fireEvent.playing(video);

    expect(document.activeElement).toBe(video);
  });

  it('замер «до первого кадра» идёт от нажатия и отправляется один раз', async () => {
    let clock = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
    const send = vi.fn(() => Promise.resolve());
    const { video } = setup({ reportPlayback: send });

    fireEvent.click(screen.getByRole('button', { name: PLAY_LABEL }));
    fireEvent.play(video);
    clock += 1500;
    fireEvent.playing(video);
    fireEvent.playing(video);
    await act(() => Promise.resolve());

    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({ kind: 'started', firstFrameMs: 1500 });
  });
});
