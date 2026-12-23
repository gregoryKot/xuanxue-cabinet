// Название школы — знак места, а не заголовок экрана: оно набрано шрифтом
// текста, и переменная заголовков на него не действует (ADR-0043, ADR-0211).
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SchoolWordmark } from './SchoolWordmark';

describe('SchoolWordmark', () => {
  it('название набрано шрифтом текста — в стиле нет --font-display', () => {
    render(<SchoolWordmark />);

    const title = screen.getByText('Школа Сюань-Сюэ');
    expect(title.style.fontFamily).not.toContain('--font-display');
  });

  it('знак и название рисуются вместе', () => {
    const { container } = render(<SchoolWordmark />);

    expect(screen.getByText('Школа Сюань-Сюэ')).toBeInTheDocument();
    // Знак декоративный (alt="", SchoolMark.tsx) — доступное имя строки
    // целиком несёт видимый текст рядом.
    expect(container.querySelector('img[alt=""]')).not.toBeNull();
  });
});
