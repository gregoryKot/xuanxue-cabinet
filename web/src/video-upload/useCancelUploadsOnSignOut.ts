// Выход, 401 и вход под другим аккаунтом обрывают все загрузки видео: иначе части
// чужой сессии дошли бы до сервера уже под новой (ADR-0205). Все три случая видны
// как смена `me.id` в AuthProvider (clear() и 401 обнуляют `me`).
import { useEffect, useRef } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { cancelAllVideoUploads } from './videoUploadStore';

export function useCancelUploadsOnSignOut(): void {
  const meId = useAuth().me?.id ?? null;
  const previousId = useRef<string | null>(null);
  useEffect(() => {
    // Первый вход (null → id) загрузок ещё не имеет; важен только уход с аккаунта.
    if (previousId.current !== null && previousId.current !== meId) {
      cancelAllVideoUploads();
    }
    previousId.current = meId;
  }, [meId]);
}
