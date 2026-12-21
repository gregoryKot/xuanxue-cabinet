import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LOADING_TEXT, PLAY_LABEL, PlayerPoster } from './PlayerPoster';

function renderPoster(props: Partial<Parameters<typeof PlayerPoster>[0]> = {}) {
  const handlers = { onPress: vi.fn(), onPosterLoad: vi.fn(), onPosterError: vi.fn() };
  const view = render(
    <PlayerPoster status="poster" posterUrl="/api/x/poster" {...handlers} {...props} />,
  );
  return { ...view, ...handlers };
}

describe('PlayerPoster', () => {
  it('одна настоящая кнопка с понятным именем; нажатие зовёт onPress', () => {
    const { onPress } = renderPoster();

    fireEvent.click(screen.getByRole('button', { name: PLAY_LABEL }));

    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('кадр: событие load и error уходят наверх; подпись у картинки пустая', () => {
    const { container, onPosterLoad, onPosterError } = renderPoster();
    const img = container.querySelector('img');
    if (!img) throw new Error('нет кадра');

    fireEvent.load(img);
    fireEvent.error(img);

    expect(img).toHaveAttribute('alt', '');
    expect(onPosterLoad).toHaveBeenCalledTimes(1);
    expect(onPosterError).toHaveBeenCalledTimes(1);
  });

  it('кадра нет — тёмная сцена без картинки, кнопка на месте', () => {
    const { container } = renderPoster({ posterUrl: null });

    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByRole('button', { name: PLAY_LABEL })).toBeInTheDocument();
  });

  it('длительность известна — подпись словами; неизвестна — подписи нет', () => {
    const { rerender } = renderPoster({ durationSeconds: 3480 });
    expect(screen.getByText('58 минут')).toBeInTheDocument();

    rerender(
      <PlayerPoster
        status="poster"
        posterUrl={null}
        onPress={vi.fn()}
        onPosterLoad={vi.fn()}
        onPosterError={vi.fn()}
      />,
    );
    expect(screen.queryByText(/минут/)).toBeNull();
  });

  it('«Загружаем…» только на запуске, кнопка помечена занятой', () => {
    const { rerender } = renderPoster();
    expect(screen.queryByText(LOADING_TEXT)).toBeNull();

    rerender(
      <PlayerPoster
        status="starting"
        posterUrl={null}
        onPress={vi.fn()}
        onPosterLoad={vi.fn()}
        onPosterError={vi.fn()}
      />,
    );

    expect(screen.getByRole('status')).toHaveTextContent(LOADING_TEXT);
    expect(screen.getByRole('button', { name: PLAY_LABEL })).toHaveAttribute(
      'aria-busy',
      'true',
    );
  });
});
