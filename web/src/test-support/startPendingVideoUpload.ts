// Загрузка в сторе (video-upload/videoUploadStore.ts), которая «идёт» и не кончается:
// запрос старта не отвечает. Для тестов экранов, которым важно лишь «грузится».
// Снять — cancelVideoUpload(key); незаконченные сбрасывает общий afterEach в setupTests.ts.
import { ANSWER_VIDEO_LIMITS } from '@xuanxue/shared';
import { startVideoUpload } from '../video-upload/startVideoUpload';
import { compressVideo } from '../video-upload/compressVideo';
import { makeFakeTransport, type FakeUploadResult } from './fakeVideoTransport';

export function startPendingVideoUpload(key: string): void {
  const transport = makeFakeTransport({ start: () => new Promise(() => {}) });
  startVideoUpload<FakeUploadResult>(key, {
    file: new File([new Uint8Array(20)], 'a.mp4'),
    createTransport: () => transport,
    onDone: () => {},
    maxBytes: ANSWER_VIDEO_LIMITS.maxBytes,
    tooLargeMessage: 'слишком большой',
    sleep: () => new Promise(() => {}),
    canCompress: false,
    compress: compressVideo,
    isKeyed: true,
  });
}
