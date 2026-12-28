// Поля записи после перезагрузки вкладки (ADR-0212): название, ссылка и «пост придержан»
// есть только у незаконченной загрузки на сервере. Возвращаем их вместе с карточкой, иначе
// повторный старт стёр бы их там, и забываем, когда этой загрузки больше нет.
import { useCallback, useEffect } from 'react';
import { useLatest } from '../hooks/useLatest';
import type { usePendingRecordingUploads } from './usePendingRecordingUploads';
import type { useRecordingFields } from './useRecordingFields';

export function useRestoredRecordingFields(
  { pending, list, isCheckingLock, isElsewhere, remove }: PendingUploads,
  { restore, forgetRestored, forgetUnlisted }: RecordingFields,
  isIdle: boolean,
) {
  // Пока идёт проверка замка и пока загрузку ведёт другая вкладка, не подставляем.
  const restorable = isCheckingLock || isElsewhere ? null : pending;
  // Через ref, а не зависимостью: конец загрузки не должен подставить поля заново из
  // списка, который ещё не перечитан.
  const isIdleRef = useLatest(isIdle);
  useEffect(() => {
    if (restorable && isIdleRef.current) restore(restorable);
  }, [restorable, restore, isIdleRef]);
  useEffect(() => {
    if (list && isIdleRef.current) forgetUnlisted(list);
  }, [list, forgetUnlisted, isIdleRef]);

  /** «Начать заново» с другим файлом: забыть надо до старта, эффект бы опоздал. Ссылка
   * остаётся в поле — это то же занятие, и учитель её видит. */
  const replace = useCallback(
    async (videoId: string) => {
      await remove(videoId);
      forgetRestored(true);
    },
    [remove, forgetRestored],
  );
  return { replace };
}

type PendingUploads = ReturnType<typeof usePendingRecordingUploads>;
type RecordingFields = ReturnType<typeof useRecordingFields>;
