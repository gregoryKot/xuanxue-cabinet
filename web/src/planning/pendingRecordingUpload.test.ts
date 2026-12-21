import { describe, expect, it } from 'vitest';
import type { PendingRecordingUploadDto } from '@xuanxue/shared';
import { isDifferentFile, pendingUploadPercent } from './pendingRecordingUpload';

const PART = 8;
function upload(
  overrides: Partial<PendingRecordingUploadDto> = {},
): PendingRecordingUploadDto {
  return {
    id: 'v1',
    partBytes: PART,
    partCount: 5,
    receivedParts: [1, 2, 3],
    lessonId: 'l1',
    sizeBytes: 40,
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

describe('pendingUploadPercent', () => {
  it('процент — по принятым частям ответа сервера', () => {
    expect(pendingUploadPercent(upload())).toBe(60);
  });

  it('последняя часть короче: принятых байт не больше размера файла, и не выше 99', () => {
    expect(
      pendingUploadPercent(upload({ receivedParts: [1, 2, 3, 4, 5], sizeBytes: 33 })),
    ).toBe(99);
  });

  it('ничего не принято — 0', () => {
    expect(pendingUploadPercent(upload({ receivedParts: [] }))).toBe(0);
  });
});

describe('isDifferentFile', () => {
  it('другой размер — другой файл; тот же размер — решает сервер по отпечатку', () => {
    expect(isDifferentFile(upload(), new File([new Uint8Array(41)], 'a.mp4'))).toBe(true);
    expect(isDifferentFile(upload(), new File([new Uint8Array(40)], 'a.mp4'))).toBe(
      false,
    );
  });
});
