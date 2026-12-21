import { describe, expect, it } from 'vitest';
import {
  PUBLIC_RECORDING_TOKEN_BYTES,
  PUBLIC_RECORDING_TOKEN_PATTERN,
  publicRecordingPath,
  publicRecordingVideoSrc,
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

describe('publicRecordingVideoSrc', () => {
  it('адрес файла лежит под /api/public/recordings/<токен>/video', () => {
    expect(publicRecordingVideoSrc('abc')).toBe('/api/public/recordings/abc/video');
  });
});

describe('publicRecordingPath', () => {
  it('путь страницы записи — /r/<токен>', () => {
    expect(publicRecordingPath('abc')).toBe('/r/abc');
  });
});
