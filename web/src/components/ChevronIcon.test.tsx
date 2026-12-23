import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ChevronIcon } from './ChevronIcon';

function renderIcon(props: Parameters<typeof ChevronIcon>[0]) {
  const { container, rerender } = render(<ChevronIcon {...props} />);
  return { icon: () => container.querySelector('svg') as SVGSVGElement, rerender };
}

describe('ChevronIcon', () => {
  it('знак раскрытия поворачивается с переходом в обе стороны', () => {
    const { icon, rerender } = renderIcon({ collapsed: true });
    expect(icon().style.transform).toBe('rotate(-90deg)');
    expect(icon().style.transition).toContain('transform');

    rerender(<ChevronIcon collapsed={false} />);
    expect(icon().style.transform).toBe('rotate(0deg)');
    expect(icon().style.transition).toContain('transform');
  });

  it('без collapsed чужой transform остаётся — центрирование в Select', () => {
    const { icon } = renderIcon({ style: { transform: 'translateY(-50%)' } });
    expect(icon().style.transform).toBe('translateY(-50%)');
    expect(icon().style.transition).toBe('');
  });
});
