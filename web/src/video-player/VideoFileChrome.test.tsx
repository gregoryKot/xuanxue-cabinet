// Свои кнопки в VideoFilePlayer (ADR-0208, шаг 13): появляются после первого
// кадра на записях занятий, снимают нативные controls и уходят под плашкой
// отказа; у видео без hasCover (экзамен, миниатюры) разметка прежняя.
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VideoFilePlayer } from '../components/VideoFilePlayer';
import { BACK_LABEL } from './PlayerChrome';
import { PLAY_LABEL } from './PlayerPoster';

afterEach(() => vi.restoreAllMocks());

function setup(props: Partial<Parameters<typeof VideoFilePlayer>[0]> = {}) {
  const view = render(<VideoFilePlayer src="/api/x" size="full" hasCover {...props} />);
  const video = view.container.querySelector('video') as HTMLVideoElement;
  video.play = vi.fn(() => Promise.resolve());
  return { ...view, video };
}

describe('VideoFilePlayer со своими кнопками', () => {
  it('после первого кадра: свои кнопки, нативных controls нет (иначе двойные кнопки)', async () => {
    const { video, container } = setup();
    fireEvent.click(screen.getByRole('button', { name: PLAY_LABEL }));

    fireEvent.playing(video);

    expect(await screen.findByRole('button', { name: BACK_LABEL })).toBeInTheDocument();
    await vi.waitFor(() => expect(video).not.toHaveAttribute('controls'));
    expect(container.querySelector('.xuanxue-player-wrap')).not.toBeNull();
  });

  it('плашка отказа: панель уходит, нативные controls возвращаются', async () => {
    const { video } = setup();
    fireEvent.click(screen.getByRole('button', { name: PLAY_LABEL }));
    fireEvent.playing(video);
    await screen.findByRole('button', { name: BACK_LABEL });
    Object.defineProperty(video, 'error', { value: { code: 4 } });

    fireEvent.error(video);
    fireEvent.error(video);

    expect(screen.queryByRole('button', { name: BACK_LABEL })).toBeNull();
    expect(video).toHaveAttribute('controls');
    expect(screen.getByRole('link', { name: 'Скачать' })).toBeInTheDocument();
  });

  it.each(['full', 'tile', 'thumb'] as const)(
    'без hasCover (%s): разметка прежняя, ни одного класса плеера и нативные controls',
    (size) => {
      const { video, container } = setup({ hasCover: false, size });

      fireEvent.playing(video);

      expect(container.innerHTML).not.toContain('xuanxue-player');
      expect(video).toHaveAttribute('controls');
      expect(screen.queryByRole('button', { name: BACK_LABEL })).toBeNull();
    },
  );
});
