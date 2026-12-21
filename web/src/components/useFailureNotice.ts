// Плеер перешёл в состояние отказа — один раз сообщить об этом странице (у
// записи без входа она по сигналу проверяет, не закрыли ли ссылку).
import { useEffect } from 'react';
import { useLatest } from '../hooks/useLatest';

export function useFailureNotice(failure: unknown, onFailure?: () => void): void {
  const onFailureRef = useLatest(onFailure);
  useEffect(() => {
    if (failure) onFailureRef.current?.();
  }, [failure, onFailureRef]);
}
