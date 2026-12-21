// Запасной путь (ADR-0208): чанк со своими кнопками не пришёл — слот пуст,
// `onReady(true)` не звучит (значит, у видео остаются нативные controls), а сбой
// связи не уходит отчётом на сервер и владельцу в Telegram.
import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { reportClientError } from '../errors/reportClientError';
import { ChromeSlot, preloadChrome } from './ChromeSlot';

vi.mock('./PlayerChrome', () => {
  throw new Error('Failed to fetch dynamically imported module');
});
vi.mock('../errors/reportClientError', () => ({ reportClientError: vi.fn() }));

describe('чанк со своими кнопками не загрузился', () => {
  it('слот пуст, панель не объявлена готовой, отчёта нет, страница жива', async () => {
    // React 19 пишет пойманную границей ошибку в console.error: это сигнал,
    // что слот отработал сбой, а не просто ещё не дорисовался.
    const caught = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const onReady = vi.fn();

    const { container } = render(
      <ChromeSlot
        videoRef={{ current: null }}
        containerRef={{ current: null }}
        onReady={onReady}
      />,
    );
    await vi.waitFor(() => expect(caught).toHaveBeenCalled());

    expect(container).toBeEmptyDOMElement();
    expect(onReady).not.toHaveBeenCalled();
    expect(reportClientError).not.toHaveBeenCalled();
  });

  it('предзагрузка с тем же сбоем молчит', async () => {
    preloadChrome();
    await Promise.resolve();

    expect(reportClientError).not.toHaveBeenCalled();
  });
});
