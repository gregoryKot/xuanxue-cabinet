// Маппер незаконченной загрузки (ADR-0209): точный набор полей — внутренних нет.
import { Types } from 'mongoose';
import { toPendingRecordingUploadDto } from './lesson-video-pending.mapper';
import type { RawLeanPendingUpload } from './lesson-video-pending.mapper';

const lessonId = new Types.ObjectId();
const base = {
  _id: new Types.ObjectId(),
  key: 'lesson-videos/secret-key',
  uploadId: 'secret-upload',
  fingerprint: 'secret-fingerprint',
  status: 'uploading',
  sizeBytes: 5_000_000,
  parts: [
    { n: 2, etag: 'secret-etag-2' },
    { n: 1, etag: 'secret-etag-1' },
  ],
  lessonId,
  createdAt: new Date('2026-12-21T10:00:00Z'),
  updatedAt: new Date('2026-12-21T10:05:00Z'),
} as unknown as RawLeanPendingUpload;

describe('toPendingRecordingUploadDto', () => {
  it('без названия — ключа title нет; внутренних полей нет вовсе', () => {
    const dto = toPendingRecordingUploadDto(base);

    expect(Object.keys(dto).sort()).toEqual(
      [
        'createdAt',
        'id',
        'lessonId',
        'partBytes',
        'partCount',
        'receivedParts',
        'sizeBytes',
        'updatedAt',
      ].sort(),
    );
    expect(dto).toMatchObject({
      lessonId: lessonId.toString(),
      receivedParts: [1, 2],
      createdAt: '2026-12-21T10:00:00.000Z',
      updatedAt: '2026-12-21T10:05:00.000Z',
    });
    expect(JSON.stringify(dto)).not.toMatch(/secret/);
  });

  it('с названием — title в ответе', () => {
    expect(toPendingRecordingUploadDto({ ...base, title: 'Разбор' }).title).toBe(
      'Разбор',
    );
  });

  it('ссылка и придержанный пост — в ответе; holdPost: false не отдаётся', () => {
    const url = 'https://youtu.be/abc';

    expect(toPendingRecordingUploadDto({ ...base, url }).url).toBe(url);
    expect(toPendingRecordingUploadDto({ ...base, holdPost: true }).holdPost).toBe(true);
    expect(toPendingRecordingUploadDto({ ...base, holdPost: false })).not.toHaveProperty(
      'holdPost',
    );
  });
});
