import { describe, expect, it } from 'vitest';
import {
  PUBLIC_RECORDING_TOKEN_BYTES,
  PUBLIC_RECORDING_TOKEN_PATTERN,
} from './public-recordings';

describe('токен публичной записи', () => {
  it('24 байта в base64url проходят формат', () => {
    const token = Buffer.alloc(PUBLIC_RECORDING_TOKEN_BYTES, 255).toString('base64url');
    expect(PUBLIC_RECORDING_TOKEN_PATTERN.test(token)).toBe(true);
  });

  it.each(['', 'short', 'a'.repeat(33), `${'a'.repeat(31)}/`, `${'a'.repeat(31)}=`])(
    'мусор %j не проходит формат',
    (value) => {
      expect(PUBLIC_RECORDING_TOKEN_PATTERN.test(value)).toBe(false);
    },
  );
});
