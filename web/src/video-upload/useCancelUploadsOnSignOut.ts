// Конец сессии (выход, 401, вход под другим аккаунтом) обрывает все загрузки видео:
// иначе части чужой сессии дошли бы до сервера уже под новой (ADR-0205). Смотрим на
// статус, а не только на `me`: сетевой сбой или 5xx при перечитывании сессии тоже
// обнуляют `me` (статус offline), но сессия жива и загрузка рассчитана пережить потерю
// связи (ADR-0137) — loading, offline и blocked её не трогают.
import { useEffect, useRef } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { cancelAllVideoUploads } from './videoUploadStore';

export function useCancelUploadsOnSignOut(): void {
  const { me, status } = useAuth();
  const meId = me?.id ?? null;
  // Последний известный аккаунт: переживает offline, где `me` на время пуст.
  const knownId = useRef<string | null>(null);
  useEffect(() => {
    if (status === 'guest') {
      cancelAllVideoUploads();
      knownId.current = null;
      return;
    }
    if (meId === null) return;
    if (knownId.current !== null && knownId.current !== meId) cancelAllVideoUploads();
    knownId.current = meId;
  }, [meId, status]);
}
