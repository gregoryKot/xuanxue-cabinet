import { describe, expect, it } from 'vitest';
import { maskReportedPath } from './maskReportedPath';

describe('maskReportedPath', () => {
  it('токен записи без входа заменяется шаблоном', () => {
    expect(maskReportedPath('/r/Ab_-Ab_-Ab_-Ab_-Ab_-Ab_-Ab_-Ab_-')).toBe('/r/:token');
    expect(maskReportedPath('/R/мусор')).toBe('/r/:token');
  });

  it('остальные пути остаются как есть', () => {
    expect(maskReportedPath('/planning')).toBe('/planning');
    expect(maskReportedPath('/rooms/r/x')).toBe('/rooms/r/x');
  });
});
