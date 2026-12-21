// Запасной путь (ADR-0208): панель упала при рендере — слот пуст, `onReady(true)`
// не звучит (у видео остаются нативные controls), а ошибка уходит отчётом, как
// у любой границы ошибок (ADR-0071).
import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { reportClientError } from '../errors/reportClientError';
import { ChromeSlot } from './ChromeSlot';

vi.mock('./PlayerChrome', () => ({
  default: () => {
    throw new Error('панель упала');
  },
}));
vi.mock('../errors/reportClientError', () => ({ reportClientError: vi.fn() }));

describe('панель плеера упала при рендере', () => {
  it('слот пуст, панель не объявлена готовой, ошибка отправлена', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const onReady = vi.fn();

    const { container } = render(
      <ChromeSlot
        videoRef={{ current: null }}
        containerRef={{ current: null }}
        onReady={onReady}
      />,
    );
    await vi.waitFor(() => expect(reportClientError).toHaveBeenCalledTimes(1));

    expect(reportClientError).toHaveBeenCalledWith('render', expect.any(Error));
    expect(container).toBeEmptyDOMElement();
    expect(onReady).not.toHaveBeenCalled();
  });
});
