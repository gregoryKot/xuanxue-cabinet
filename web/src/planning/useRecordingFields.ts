// Название и ссылка записи занятия: значения живут в recordingUploadSession.ts, а не только
// в состоянии экрана, — транспорт загрузки читает их в момент запроса и после возврата на
// страницу занятия (старый экземпляр хука к тому времени размонтирован).
import { useCallback, useState } from 'react';
import type { PendingRecordingUploadDto } from '@xuanxue/shared';
import {
  forgetRestoredUpload,
  patchUploadSession,
  readUploadSession,
  restoreUploadSession,
} from './recordingUploadSession';
import { toRecordingFields, validateRecordingForm } from './recordingFormInput';

export function useRecordingFields(storeKey: string) {
  const [title, setTitleState] = useState(() => readUploadSession(storeKey).title);
  const [url, setUrlState] = useState(() => readUploadSession(storeKey).url);
  // Флаги — тоже состоянием: поля при них могут остаться пустыми, и без своего состояния
  // экран не перерисовался бы.
  const [isPostHeld, setPostHeld] = useState(
    () => readUploadSession(storeKey).isPostHeld,
  );
  const [isLinkRestored, setLinkRestored] = useState(
    () => readUploadSession(storeKey).isLinkRestored,
  );
  // Ошибка ссылки — после ухода с поля или после броска файла, а не с первой буквы набора.
  const [isUrlChecked, setUrlChecked] = useState(false);

  const setTitle = useCallback(
    (value: string) => {
      patchUploadSession(storeKey, { title: value, isTitleTouched: true });
      setTitleState(value);
    },
    [storeKey],
  );
  const setUrl = useCallback(
    (value: string) => {
      patchUploadSession(storeKey, {
        url: value,
        isUrlTouched: true,
        isPostHeld: false,
      });
      setUrlState(value);
      setPostHeld(false);
    },
    [storeKey],
  );
  const readFields = useCallback(() => {
    const session = readUploadSession(storeKey);
    const fields = toRecordingFields(session.title, session.url);
    return session.isPostHeld ? { ...fields, holdPost: true } : fields;
  }, [storeKey]);
  const clearFields = useCallback(() => {
    patchUploadSession(storeKey, {
      title: '',
      url: '',
      isPostHeld: false,
      isLinkRestored: false,
    });
    setTitleState('');
    setUrlState('');
    setPostHeld(false);
    setLinkRestored(false);
    setUrlChecked(false);
  }, [storeKey]);
  /** Ссылка в сессии кривая: файл всё равно стартует, но ошибку на поле надо показать. */
  const checkUrlNow = useCallback(() => {
    if (validateRecordingForm(readUploadSession(storeKey).url, true)) setUrlChecked(true);
  }, [storeKey]);

  const syncFromSession = useCallback(() => {
    const session = readUploadSession(storeKey);
    setTitleState(session.title);
    setUrlState(session.url);
    setPostHeld(session.isPostHeld);
    setLinkRestored(session.isLinkRestored);
  }, [storeKey]);
  /** Поля незаконченной загрузки с сервера — после перезагрузки вкладки. */
  const restore = useCallback(
    (upload: PendingRecordingUploadDto) => {
      restoreUploadSession(storeKey, upload);
      syncFromSession();
    },
    [storeKey, syncFromSession],
  );
  /** Та загрузка убрана или заменяется (`forgetRestoredUpload`). */
  const forgetRestored = useCallback(
    (keepLink: boolean) => {
      forgetRestoredUpload(storeKey, keepLink);
      syncFromSession();
    },
    [storeKey, syncFromSession],
  );
  /** Свежий список незаконченных: подставленной загрузки в нём уже может не быть. */
  const forgetUnlisted = useCallback(
    (list: readonly PendingRecordingUploadDto[]) => {
      const { restoredUploadId } = readUploadSession(storeKey);
      if (list.some((upload) => upload.id === restoredUploadId)) return;
      forgetRestored(false);
    },
    [storeKey, forgetRestored],
  );

  return {
    restore,
    forgetRestored,
    forgetUnlisted,
    isPostHeld,
    isLinkRestored,
    title,
    url,
    setTitle,
    setUrl,
    readFields,
    clearFields,
    checkUrlNow,
    markUrlChecked: () => setUrlChecked(true),
    urlError: isUrlChecked && url.trim() ? validateRecordingForm(url, true) : null,
  };
}
