// Пульт под видео (ADR-0208, шаг 14): скорость и зеркало общие на устройство,
// скорость переживает перезагрузку источника автопочинкой.
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VideoFilePlayer } from '../components/VideoFilePlayer';
import { parsePrefs, readRawPrefs, updatePrefs } from './playerPrefs';
import { MIRROR_HINT } from './PlayerTray';
import { PLAY_LABEL } from './PlayerPoster';

function setup(props: Partial<Parameters<typeof VideoFilePlayer>[0]> = {}) {
  const view = render(<VideoFilePlayer src="/api/x" size="full" hasCover {...props} />);
  const video = view.container.querySelector('video');
  if (!video) throw new Error('нет video');
  video.play = vi.fn(() => Promise.resolve());
  return { ...view, video };
}

async function startAndFindTray(video: HTMLVideoElement) {
  fireEvent.click(screen.getByRole('button', { name: PLAY_LABEL }));
  fireEvent.playing(video);
  return screen.findByRole('button', { name: /^Скорость/ });
}

afterEach(() => vi.restoreAllMocks());

describe('пульт под видео', () => {
  it('до запуска пульта нет, после первого кадра он под видео, а не внутри сцены', async () => {
    const { video, container } = setup();
    expect(screen.queryByRole('button', { name: /^Скорость/ })).toBeNull();

    const speed = await startAndFindTray(video);

    expect(speed).toHaveTextContent('Скорость 1×');
    expect(container.querySelector('.xuanxue-player-wrap')?.contains(speed)).toBe(false);
    expect(screen.getByRole('button', { name: 'Зеркало' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('скорость идёт по кругу, ставится на видео и запоминается на устройстве', async () => {
    const { video } = setup();
    const speed = await startAndFindTray(video);

    fireEvent.click(speed);
    expect(speed).toHaveTextContent('Скорость 0,75×');
    expect(video.playbackRate).toBe(0.75);
    expect(video.defaultPlaybackRate).toBe(0.75);
    expect(parsePrefs(readRawPrefs()).rate).toBe(0.75);

    for (let i = 0; i < 4; i += 1) fireEvent.click(speed);
    expect(speed).toHaveTextContent('Скорость 1×');
    expect(video.playbackRate).toBe(1);
  });

  it('второй плеер на странице сразу берёт скорость, а зеркало — вместе со своими кнопками', async () => {
    updatePrefs({ rate: 0.5, isMirrored: true });

    const { video } = setup();
    expect(video.playbackRate).toBe(0.5);

    fireEvent.click(screen.getByRole('button', { name: PLAY_LABEL }));
    fireEvent.playing(video);
    await waitFor(() => expect(video.style.transform).toBe('scaleX(-1)'));
    expect(video.controls).toBe(false);
  });

  it('автопочинка сбросила скорость — на loadstart и loadedmetadata она возвращается', () => {
    updatePrefs({ rate: 0.75 });
    const { video } = setup();

    video.playbackRate = 1;
    fireEvent(video, new Event('loadstart'));
    expect(video.playbackRate).toBe(0.75);

    video.playbackRate = 1;
    fireEvent(video, new Event('loadedmetadata'));
    expect(video.playbackRate).toBe(0.75);
  });

  it('зеркало отражает только видео, aria-pressed, подсказка один раз за устройство', async () => {
    const { video, container } = setup();
    const speed = await startAndFindTray(video);
    const mirror = screen.getByRole('button', { name: 'Зеркало' });

    fireEvent.click(mirror);
    expect(mirror).toHaveAttribute('aria-pressed', 'true');
    expect(video.style.transform).toBe('scaleX(-1)');
    expect(container.querySelector('.xuanxue-player-wrap')).not.toHaveStyle({
      transform: 'scaleX(-1)',
    });
    expect(speed.style.transform).toBe('');
    expect(screen.getByText(MIRROR_HINT)).toHaveAttribute('role', 'status');

    fireEvent.click(mirror);
    expect(video.style.transform).toBe('');
    expect(screen.queryByText(MIRROR_HINT)).toBeNull();

    fireEvent.click(mirror);
    expect(screen.queryByText(MIRROR_HINT)).toBeNull();
    expect(parsePrefs(readRawPrefs()).isMirrored).toBe(true);
  });

  it('смена скорости не плодит живых областей: скринридеру хватает имени кнопки', async () => {
    const { video } = setup();
    const speed = await startAndFindTray(video);

    fireEvent.click(speed);

    const announced = screen.queryAllByRole('status').map((node) => node.textContent);
    expect(announced.join(' ')).not.toContain('Скорость');
  });

  it('без hasCover пульта нет, скорость и зеркало на видео не применяются', () => {
    updatePrefs({ rate: 0.5, isMirrored: true });

    const { video } = setup({ hasCover: false });

    expect(screen.queryByRole('button', { name: /^Скорость/ })).toBeNull();
    expect(video.playbackRate).toBe(1);
    expect(video.style.transform).toBe('');
  });
});
