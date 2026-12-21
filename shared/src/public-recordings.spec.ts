import { describe, expect, it } from 'vitest';
import {
  PUBLIC_RECORDING_TOKEN_LENGTH,
  PUBLIC_RECORDING_TOKEN_PATTERN,
  publicRecordingPath,
} from './public-recordings';

describe('токен публичной записи', () => {
  it('24 байта в base64url — ровно длина из константы', () => {
    const token = Buffer.alloc(24, 255).toString('base64url');
    expect(token).toHaveLength(PUBLIC_RECORDING_TOKEN_LENGTH);
    expect(PUBLIC_RECORDING_TOKEN_PATTERN.test(token)).toBe(true);
  });

  it.each(['', 'short', 'a'.repeat(33), `${'a'.repeat(31)}/`, `${'a'.repeat(31)}=`])(
    'мусор %j не проходит формат',
    (value) => {
      expect(PUBLIC_RECORDING_TOKEN_PATTERN.test(value)).toBe(false);
    },
  );

  it('путь страницы — /r/<токен>', () => {
    expect(publicRecordingPath('abc')).toBe('/r/abc');
  });
});
