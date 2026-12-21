import { describe, expect, it } from 'vitest';
import { maskReportedPath } from './maskReportedPath';

describe('maskReportedPath', () => {
  it('токен записи без входа заменяется шаблоном', () => {
    expect(maskReportedPath('/r/Ab_-Ab_-Ab_-Ab_-Ab_-Ab_-Ab_-Ab_-')).toBe('/r/:token');
    expect(maskReportedPath('/R/мусор')).toBe('/r/:token');
  });

  it('абсолютный адрес: хост и query остаются, токен уходит', () => {
    expect(maskReportedPath('https://kabinet.example/r/Ab_-Ab_-?x=1#top')).toBe(
      'https://kabinet.example/r/:token?x=1#top',
    );
  });

  it('остальные пути остаются как есть', () => {
    expect(maskReportedPath('/planning')).toBe('/planning');
    expect(maskReportedPath('/rooms/r/x')).toBe('/rooms/r/x');
  });
});
