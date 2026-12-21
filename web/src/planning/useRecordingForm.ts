// Оркестрация записи занятия (ADR-0207): файл выбран или брошен — загрузка стартует сразу
// (общий загрузчик video-upload/, без сжатия — ADR-0180), `complete` сам ставит запись в
// занятие и отдаёт его целиком, экран берёт список записей из ответа. Название и ссылка
// необязательны и уходят с файлом; запись одной ссылкой, без файла, — отдельное действие.
import { useCallback, useState } from 'react';
import {
  LESSON_VIDEO_LIMITS,
  LESSON_VIDEO_TOO_LARGE_MESSAGE,
  type LessonDto,
  type RecordingDto,
} from '@xuanxue/shared';
import { apiRoute } from '../api/apiRoute';
import { serverNow } from '../api/serverClock';
import { useLatest } from '../hooks/useLatest';
import { useVideoUpload } from '../video-upload/useVideoUpload';
import { isVideoUploadActive } from '../video-upload/videoUploadState';
import { lessonVideoTransport } from './lessonVideoTransport';
import { lessonPagePath } from './lessonUploadLabel';
import { holdUploadLock, runningUploadId } from './recordingUploadLock';
import { toRecordingFields, validateRecordingForm } from './recordingFormInput';
import { recordingReadyText } from './recordingReadyText';
import { useRecordingByLink } from './useRecordingByLink';

const STARTED_ANNOUNCEMENT = 'Файл выбран, загрузка началась';

export function useRecordingForm(
  lessonId: string,
  onRecordings: (recordings: RecordingDto[]) => void,
  uploadLabel: string,
  onChanged: () => void,
) {
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [readyText, setReadyText] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [isLinkTaken, setLinkTaken] = useState(false);
  const storeKey = `lesson-recording:${lessonId}`;
  // Поля читаются в момент запроса, а не при выборе файла: их правят и во время загрузки.
  const fields = useLatest(toRecordingFields(title, url));

  const clearFields = useCallback(() => {
    setTitle('');
    setUrl('');
  }, []);
  const handleDone = useCallback(
    (lesson: LessonDto) => {
      onRecordings(lesson.recordings);
      setReadyText(recordingReadyText(lesson.startsAt, serverNow()));
      clearFields();
      onChanged();
    },
    [onRecordings, onChanged, clearFields],
  );
  const createTransport = useCallback(
    () =>
      lessonVideoTransport(lessonId, () => fields.current, {
        onStarted: (videoId) => holdUploadLock(videoId, storeKey),
        onLinkTaken: () => setLinkTaken(true),
      }),
    [lessonId, fields, storeKey],
  );
  const upload = useVideoUpload<LessonDto>({
    createTransport,
    onDone: handleDone,
    maxBytes: LESSON_VIDEO_LIMITS.maxBytes,
    tooLargeMessage: LESSON_VIDEO_TOO_LARGE_MESSAGE,
    // Файл смонтирован; сжатие часа видео держало бы результат в памяти вкладки (ADR-0180).
    canCompress: false,
    uploadKey: storeKey,
    // Плашка загрузки на других экранах (UploadBanner.tsx): что грузится и куда вернуться.
    label: uploadLabel,
    returnTo: lessonPagePath(lessonId),
  });
  const { selectFile, reset } = upload;
  const urlError = url.trim() ? validateRecordingForm(url, true) : null;

  const pickFile = useCallback(
    (picked: File) => {
      if (urlError) {
        // Файл не стартует с кривой ссылкой: поле с ошибкой уже открыто, скринридеру говорим то же.
        setAnnouncement(urlError);
        return;
      }
      setFile(picked);
      setLinkTaken(false);
      setReadyText(null);
      setAnnouncement(STARTED_ANNOUNCEMENT);
      selectFile(picked);
    },
    [selectFile, urlError],
  );

  // «Отменить»: загрузка снимается и на сервере — иначе недокачанный файл висел бы там
  // до уборщика. Идёт ли она ещё в этой вкладке, знает реестр замков.
  const cancelUpload = useCallback(() => {
    const videoId = runningUploadId(storeKey);
    reset();
    if (videoId === null) return;
    void apiRoute('DELETE /recording-uploads/:videoId', { params: { videoId } })
      .catch(() => undefined)
      .then(() => onChanged());
  }, [reset, storeKey, onChanged]);

  const byLink = useRecordingByLink({
    lessonId,
    title,
    url,
    onRecordings,
    onAdded: clearFields,
  });

  return {
    title,
    url,
    setTitle,
    setUrl,
    urlError,
    upload,
    isUploading: isVideoUploadActive(upload.state),
    readyText,
    announcement,
    pickFile,
    cancelUpload,
    /** Файл, с которым можно повторить `complete` без повторной загрузки частей. */
    retryFile: file,
    /** Сервер ответил «ссылка занята»: файл встанет в занятие сам, без ссылки. */
    isLinkTaken,
    byLink,
  };
}

export type UseRecordingFormResult = ReturnType<typeof useRecordingForm>;
