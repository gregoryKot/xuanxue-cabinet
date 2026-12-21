import { describe, expect, it, vi } from 'vitest';
import type * as HttpModule from '../api/http';
import { apiFetch } from '../api/http';
import { resetApiFetchBetweenTests } from './apiFetchMock';
import { mockApiByRoute } from './mockApiByRoute';

vi.mock('../api/http', async () => {
  const actual = await vi.importActual<typeof HttpModule>('../api/http');
  return { ...actual, apiFetch: vi.fn() };
});

resetApiFetchBetweenTests();

describe('mockApiByRoute', () => {
  it('различает метод, режет query и отдаёт значение, ошибку или результат функции', async () => {
    mockApiByRoute({
      'GET /items': [1],
      'POST /items': (body: unknown) => ({ got: body }),
      'DELETE /items': new Error('нельзя'),
    });

    await expect(apiFetch('/items?limit=5')).resolves.toEqual([1]);
    await expect(apiFetch('/items', { method: 'POST', body: 'x' })).resolves.toEqual({
      got: 'x',
    });
    await expect(apiFetch('/items', { method: 'DELETE' })).rejects.toThrow('нельзя');
  });

  it('незнакомый запрос — отказ с понятным текстом', async () => {
    mockApiByRoute({});

    await expect(apiFetch('/nope', { method: 'PUT' })).rejects.toThrow(
      'неожиданный запрос: PUT /nope',
    );
  });
});
