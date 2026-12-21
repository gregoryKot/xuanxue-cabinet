// Шкала перемотки (ADR-0208): перетаскивание с перемоткой по отпусканию, тап,
// клавиатура, значения для скринридера. Дорожка 296 px от x=16 до x=312.
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ScrubBar, SCRUB_LABEL } from './ScrubBar';

const DURATION = 3480;

function setup(props: Partial<Parameters<typeof ScrubBar>[0]> = {}) {
  const onSeek = vi.fn();
  const onHold = vi.fn();
  const view = render(
    <ScrubBar
      currentTime={1390}
      duration={DURATION}
      bufferedEnd={1700}
      onSeek={onSeek}
      onHold={onHold}
      {...props}
    />,
  );
  const slider = screen.getByRole('slider', { name: SCRUB_LABEL });
  slider.getBoundingClientRect = () => ({ left: 16, width: 296 }) as DOMRect;
  return { ...view, slider, onSeek, onHold };
}

function pointer(type: 'Down' | 'Move' | 'Up', slider: HTMLElement, clientX: number) {
  fireEvent[`pointer${type}`](slider, { clientX, pointerId: 1, isPrimary: true });
}

const setPointerCapture = vi.fn();

beforeEach(() => {
  setPointerCapture.mockClear();
  HTMLElement.prototype.setPointerCapture = setPointerCapture;
});

describe('ScrubBar: значения для скринридера', () => {
  it('слайдер с границами, текущим местом и текстом со склонениями', () => {
    const { slider } = setup();

    expect(slider).toHaveAttribute('aria-valuemin', '0');
    expect(slider).toHaveAttribute('aria-valuemax', String(DURATION));
    expect(slider).toHaveAttribute('aria-valuenow', '1390');
    expect(slider).toHaveAttribute('aria-valuetext', '23 минуты 10 секунд из 58 минут');
    expect(slider).toHaveAttribute('tabindex', '0');
  });

  it('метаданных ещё нет — максимум 0, бегунок в начале', () => {
    const { slider, container } = setup({ currentTime: 0, duration: Number.NaN });

    expect(slider).toHaveAttribute('aria-valuemax', '0');
    expect(
      container.querySelector<HTMLElement>('.xuanxue-player-thumb')?.style.left,
    ).toBe('0%');
  });

  it('слои: загружено и просмотрено в процентах от записи', () => {
    const { container } = setup({ currentTime: 1740, bufferedEnd: 2610 });

    expect(
      container.querySelector<HTMLElement>('.xuanxue-player-played')?.style.width,
    ).toBe('50%');
    expect(
      container.querySelector<HTMLElement>('.xuanxue-player-loaded')?.style.width,
    ).toBe('75%');
  });
});

describe('ScrubBar: палец', () => {
  it('правая кнопка мыши перетаскивания не начинает', () => {
    const { slider, onHold } = setup();

    fireEvent.pointerDown(slider, {
      clientX: 100,
      pointerId: 1,
      isPrimary: true,
      button: 2,
    });

    expect(slider).toHaveAttribute('data-dragging', 'false');
    expect(onHold).not.toHaveBeenCalled();
  });

  it('потеря захвата без pointerup заканчивает перетаскивание без перемотки', () => {
    const { slider, onSeek, onHold } = setup();
    pointer('Down', slider, 100);

    fireEvent.lostPointerCapture(slider, { pointerId: 1 });

    expect(slider).toHaveAttribute('data-dragging', 'false');
    expect(onHold).toHaveBeenLastCalledWith(false);
    expect(onSeek).not.toHaveBeenCalled();
  });

  it('перетаскивание: видео не дёргается, пузырь показывает время, перемотка по отпусканию', () => {
    const { slider, onSeek, onHold, container } = setup();

    pointer('Down', slider, 164);
    expect(onHold).toHaveBeenLastCalledWith(true);
    expect(container.querySelector('.xuanxue-player-bubble')).toHaveTextContent('29:00');
    pointer('Move', slider, 238);
    expect(container.querySelector('.xuanxue-player-bubble')).toHaveTextContent('43:30');
    pointer('Move', slider, 400);
    expect(container.querySelector('.xuanxue-player-bubble')).toHaveTextContent('58:00');
    expect(onSeek).not.toHaveBeenCalled();
    pointer('Up', slider, 312);

    expect(onSeek).toHaveBeenCalledTimes(1);
    expect(onSeek).toHaveBeenCalledWith(DURATION);
    expect(onHold).toHaveBeenLastCalledWith(false);
    expect(container.querySelector('.xuanxue-player-bubble')).toBeNull();
    expect(setPointerCapture).toHaveBeenCalledWith(1);
  });

  it('тап по дорожке — перемотка в эту точку', () => {
    const { slider, onSeek } = setup();

    pointer('Down', slider, 90);
    pointer('Up', slider, 90);

    expect(onSeek).toHaveBeenCalledWith(870);
  });

  it('после отпускания бегунок стоит на цели, пока плеер не сообщил новое время', () => {
    const { slider, container, rerender, onSeek, onHold } = setup();
    pointer('Down', slider, 164);
    pointer('Up', slider, 164);
    const thumb = () => container.querySelector<HTMLElement>('.xuanxue-player-thumb');

    expect(thumb()?.style.left).toBe('50%');
    rerender(
      <ScrubBar
        currentTime={1741}
        duration={DURATION}
        bufferedEnd={1700}
        onSeek={onSeek}
        onHold={onHold}
      />,
    );

    expect(thumb()?.style.left).toBe(`${(1741 / DURATION) * 100}%`);
  });

  it('движение без нажатия и отмена жеста ничего не перематывают', () => {
    const { slider, onSeek, onHold } = setup();

    pointer('Move', slider, 100);
    pointer('Up', slider, 100);
    pointer('Down', slider, 100);
    fireEvent.pointerCancel(slider, { pointerId: 1 });
    pointer('Up', slider, 200);

    expect(onSeek).not.toHaveBeenCalled();
    expect(onHold).toHaveBeenLastCalledWith(false);
  });

  it('не основной палец и неизвестная длительность игнорируются', () => {
    const second = setup();
    fireEvent.pointerDown(second.slider, {
      clientX: 100,
      pointerId: 2,
      isPrimary: false,
    });
    expect(second.onHold).not.toHaveBeenCalled();
    second.unmount();

    const early = setup({ duration: Number.NaN });
    pointer('Down', early.slider, 100);

    expect(early.onHold).not.toHaveBeenCalled();
  });
});

describe('ScrubBar: клавиатура', () => {
  it.each([
    ['ArrowRight', 1395],
    ['ArrowLeft', 1385],
    ['PageUp', 1450],
    ['PageDown', 1330],
    ['Home', 0],
    ['End', DURATION],
  ])('%s перематывает на %s с', (key, expected) => {
    const { slider, onSeek } = setup();

    fireEvent.keyDown(slider, { key });

    expect(onSeek).toHaveBeenCalledWith(expected);
  });

  it('Tab шкала не гасит и не перематывает', () => {
    const { slider, onSeek } = setup();

    const notPrevented = fireEvent.keyDown(slider, { key: 'Tab' });

    expect(notPrevented).toBe(true);
    expect(onSeek).not.toHaveBeenCalled();
  });
});
