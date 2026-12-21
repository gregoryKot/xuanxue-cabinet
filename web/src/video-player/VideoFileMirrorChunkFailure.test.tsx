// Запасной путь (ADR-0208): чанк со своими кнопками не пришёл, у видео остаются
// нативные controls, и сохранённое «Зеркало» их не отражает: шкала справа налево
// и зеркальное время читались бы неверно, а выключить зеркало было бы нечем.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { VideoFilePlayer } from '../components/VideoFilePlayer';
import { updatePrefs } from './playerPrefs';
import { PLAY_LABEL } from './PlayerPoster';

vi.mock('./PlayerChrome', () => {
  throw new Error('Failed to fetch dynamically imported module');
});
vi.mock('../errors/reportClientError', () => ({ reportClientError: vi.fn() }));

describe('зеркало без своих кнопок', () => {
  it('нативные controls остались, видео не отражено', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    updatePrefs({ isMirrored: true });
    const { container } = render(<VideoFilePlayer src="/api/x" size="full" hasCover />);
    const video = container.querySelector('video') as HTMLVideoElement;
    video.play = vi.fn(() => Promise.resolve());

    fireEvent.click(screen.getByRole('button', { name: PLAY_LABEL }));
    fireEvent.playing(video);
    // даём отказу загрузки чанка отработать
    await act(async () => {
      for (let i = 0; i < 5; i += 1) await Promise.resolve();
    });

    expect(video.controls).toBe(true);
    expect(video.style.transform).toBe('');
    updatePrefs({ isMirrored: false });
  });
});
