// Невидимый страж загрузок видео: монтируется в App.tsx внутри AuthProvider, потому
// что конец сессии (useCancelUploadsOnSignOut.ts) читает «кто вошёл» оттуда.
import { useCancelUploadsOnSignOut } from './useCancelUploadsOnSignOut';
import { useVideoUploadGuards } from './useVideoUploadGuards';

export function VideoUploadGuards(): null {
  useVideoUploadGuards();
  useCancelUploadsOnSignOut();
  return null;
}
