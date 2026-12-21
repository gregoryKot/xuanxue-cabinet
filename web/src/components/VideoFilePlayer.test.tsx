import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { VideoFilePlayer } from './VideoFilePlayer';

describe('VideoFilePlayer — onFirstPlay', () => {
  it('зовёт onFirstPlay один раз: повторный запуск и перемотка счёт не растят', () => {
    const onFirstPlay = vi.fn();
    const { container } = render(
      <VideoFilePlayer src="/api/x" size="full" onFirstPlay={onFirstPlay} />,
    );
    const video = container.querySelector('video');
    if (!video) throw new Error('нет video');

    fireEvent.playing(video);
    fireEvent.playing(video);

    expect(onFirstPlay).toHaveBeenCalledTimes(1);
  });

  it('без onFirstPlay событие playing ничего не ломает', () => {
    const { container } = render(<VideoFilePlayer src="/api/x" size="full" />);
    const video = container.querySelector('video');
    if (!video) throw new Error('нет video');

    expect(() => fireEvent.playing(video)).not.toThrow();
  });

  it('poster: по умолчанию кадр рядом с файлом, null — без атрибута', () => {
    const { container, rerender } = render(<VideoFilePlayer src="/api/x" size="full" />);
    expect(container.querySelector('video')).toHaveAttribute('poster', '/api/x/poster');

    rerender(<VideoFilePlayer src="/api/x" size="full" poster={null} />);
    expect(container.querySelector('video')).not.toHaveAttribute('poster');
  });
});

describe('VideoFilePlayer — onFailure', () => {
  it('зовётся, когда плеер перешёл в отказ: формат не открывается', () => {
    const onFailure = vi.fn();
    const { container } = render(
      <VideoFilePlayer src="/api/x" size="full" onFailure={onFailure} />,
    );
    const video = container.querySelector('video');
    if (!video) throw new Error('нет video');
    Object.defineProperty(video, 'error', {
      // 4 — MEDIA_ERR_SRC_NOT_SUPPORTED; отказ после двух таких ошибок подряд.
      value: { code: 4 },
      configurable: true,
    });

    video.load = vi.fn();

    fireEvent.error(video);
    fireEvent.error(video);

    expect(onFailure).toHaveBeenCalledTimes(1);
  });

  it('пока видео играет, onFailure молчит', () => {
    const onFailure = vi.fn();
    render(<VideoFilePlayer src="/api/x" size="full" onFailure={onFailure} />);

    expect(onFailure).not.toHaveBeenCalled();
  });
});
