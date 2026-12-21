// Файл, брошенный мимо зоны, не должен открываться в браузере вместо кабинета.
import { createEvent, fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useBlockFileNavigation } from './useBlockFileNavigation';

function Probe() {
  useBlockFileNavigation();
  return null;
}

const withTypes = (types: string[]) => ({ dataTransfer: { types } });

describe('useBlockFileNavigation', () => {
  it('dragover и drop с файлом на странице гасятся, пока экран смонтирован', () => {
    render(<Probe />);
    for (const name of ['dragOver', 'drop'] as const) {
      const event = createEvent[name](document.body, withTypes(['Files']));
      fireEvent(document.body, event);
      expect(event.defaultPrevented).toBe(true);
    }
  });

  it('текст со страницы не трогаем, после размонтирования обработчика нет', () => {
    const view = render(<Probe />);
    const text = createEvent.drop(document.body, withTypes(['text/plain']));
    fireEvent(document.body, text);
    expect(text.defaultPrevented).toBe(false);

    view.unmount();
    const file = createEvent.drop(document.body, withTypes(['Files']));
    fireEvent(document.body, file);
    expect(file.defaultPrevented).toBe(false);
  });
});
