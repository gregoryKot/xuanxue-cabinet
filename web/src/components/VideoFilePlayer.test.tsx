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
});
