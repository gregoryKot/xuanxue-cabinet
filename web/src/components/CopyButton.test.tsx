import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CopyButton } from './CopyButton';

describe('CopyButton', () => {
  it('до копирования — «Скопировать», живая область пуста; клик зовёт onCopy', () => {
    const onCopy = vi.fn();
    render(<CopyButton copied={false} onCopy={onCopy} />);

    fireEvent.click(screen.getByRole('button', { name: 'Скопировать' }));

    expect(onCopy).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('после копирования подпись «Скопировано» и объявление в живой области', () => {
    render(<CopyButton copied onCopy={vi.fn()} variant="link" />);

    expect(screen.getByRole('button', { name: 'Скопировано' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Скопировано в буфер обмена');
  });
});
