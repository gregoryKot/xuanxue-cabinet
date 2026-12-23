import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { UploadProgressTrack } from './UploadProgressTrack';

describe('UploadProgressTrack', () => {
  it('процент — в aria и в масштабе заливки, ширина не меняется', () => {
    render(
      <UploadProgressTrack
        label="Загрузка записи"
        percent={40}
        valueText="40%"
        style={{}}
      />,
    );
    const bar = screen.getByRole('progressbar', { name: 'Загрузка записи' });
    expect(bar).toHaveAttribute('aria-valuenow', '40');
    const fill = bar.firstElementChild as HTMLElement;
    expect(fill.style.transform).toBe('scaleX(0.4)');
    expect(fill.style.width).toBe('100%');
  });
});
