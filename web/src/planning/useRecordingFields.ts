// Название и ссылка записи занятия: значения живут в recordingUploadSession.ts, а не только
// в состоянии экрана, — транспорт загрузки читает их в момент запроса и после возврата на
// страницу занятия (старый экземпляр хука к тому времени размонтирован).
import { useCallback, useState } from 'react';
import { patchUploadSession, readUploadSession } from './recordingUploadSession';
import { toRecordingFields, validateRecordingForm } from './recordingFormInput';

export function useRecordingFields(storeKey: string) {
  const [title, setTitleState] = useState(() => readUploadSession(storeKey).title);
  const [url, setUrlState] = useState(() => readUploadSession(storeKey).url);
  // Ошибка ссылки — после ухода с поля или после броска файла, а не с первой буквы набора.
  const [isUrlChecked, setUrlChecked] = useState(false);

  const setTitle = useCallback(
    (value: string) => {
      patchUploadSession(storeKey, { title: value });
      setTitleState(value);
    },
    [storeKey],
  );
  const setUrl = useCallback(
    (value: string) => {
      patchUploadSession(storeKey, { url: value });
      setUrlState(value);
    },
    [storeKey],
  );
  const readFields = useCallback(() => {
    const session = readUploadSession(storeKey);
    return toRecordingFields(session.title, session.url);
  }, [storeKey]);
  const clearFields = useCallback(() => {
    patchUploadSession(storeKey, { title: '', url: '' });
    setTitleState('');
    setUrlState('');
    setUrlChecked(false);
  }, [storeKey]);
  /** Ссылка в сессии кривая: файл всё равно стартует, но ошибку на поле надо показать. */
  const checkUrlNow = useCallback(() => {
    if (validateRecordingForm(readUploadSession(storeKey).url, true)) setUrlChecked(true);
  }, [storeKey]);

  return {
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
