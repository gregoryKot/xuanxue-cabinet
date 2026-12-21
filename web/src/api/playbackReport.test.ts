import { describe, expect, it, vi } from 'vitest';
import type * as HttpModule from './http';
import { mockedApiFetch, resetApiFetchBetweenTests } from '../test-support/apiFetchMock';
import {
  lessonVideoPlaybackSender,
  publicRecordingPlaybackSender,
} from './playbackReport';

vi.mock('./http', async () => {
  const actual = await vi.importActual<typeof HttpModule>('./http');
  return { ...actual, apiFetch: vi.fn() };
});

resetApiFetchBetweenTests();

describe('отправители отчётов о воспроизведении (ADR-0206)', () => {
  it('вошедший — на адрес видео, тело — само событие', async () => {
    mockedApiFetch.mockResolvedValue(undefined);

    await lessonVideoPlaybackSender('v1')({ kind: 'failed' });

    expect(mockedApiFetch).toHaveBeenCalledWith(
      '/lesson-videos/v1/play-events',
      expect.objectContaining({ method: 'POST', body: { kind: 'failed' } }),
    );
  });

  it('зритель по ссылке — на адрес с токеном', async () => {
    mockedApiFetch.mockResolvedValue(undefined);

    await publicRecordingPlaybackSender('tok')({ kind: 'started', firstFrameMs: 900 });

    expect(mockedApiFetch).toHaveBeenCalledWith(
      '/public/recordings/tok/play-events',
      expect.objectContaining({
        method: 'POST',
        body: { kind: 'started', firstFrameMs: 900 },
      }),
    );
  });
});
