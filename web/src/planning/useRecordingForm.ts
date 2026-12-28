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
import { useVideoUpload } from '../video-upload/useVideoUpload';
import { isAssemblingFile } from '../video-upload/uploadProgressText';
import { isVideoUploadActive } from '../video-upload/videoUploadState';
import { lessonVideoTransport } from './lessonVideoTransport';
import { lessonPagePath } from './lessonUploadLabel';
import { holdUploadLock, runningUploadId } from './recordingUploadLock';
import {
  clearUploadSession,
  patchUploadSession,
  readUploadSession,
} from './recordingUploadSession';
import { recordingReadyText } from './recordingReadyText';
import { useRecordingFields } from './useRecordingFields';
import { useRecordingByLink } from './useRecordingByLink';

const STARTED_ANNOUNCEMENT = 'Файл выбран, загрузка началась';

export function useRecordingForm(
  lessonId: string,
  onRecordings: (recordings: RecordingDto[]) => void,
  uploadLabel: string,
  onChanged: () => void,
) {
  const storeKey = `lesson-recording:${lessonId}`;
  const fields = useRecordingFields(storeKey);
  const { title, url, readFields, clearFields, checkUrlNow, setUrl } = fields;
  const [readyText, setReadyText] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [file, setFile] = useState<File | null>(null);

  const handleDone = useCallback(
    (lesson: LessonDto) => {
      onRecordings(lesson.recordings);
      // Кривую ссылку не стираем: пост придержан, учителю её поправить и добавить.
      const isPostHeld = readFields().holdPost === true;
      const typedUrl = readUploadSession(storeKey).url;
      setReadyText(recordingReadyText(lesson.startsAt, serverNow(), isPostHeld));
      // Текст итога читается скринридером сам (role=status), прежнее объявление не нужно.
      setAnnouncement('');
      clearUploadSession(storeKey);
      clearFields();
      if (isPostHeld) {
        setUrl(typedUrl);
        checkUrlNow();
      }
      onChanged();
    },
    [onRecordings, onChanged, clearFields, readFields, setUrl, checkUrlNow, storeKey],
  );
  const createTransport = useCallback(
    () =>
      lessonVideoTransport(lessonId, readFields, {
        onStarted: (videoId) => {
          patchUploadSession(storeKey, { videoId });
          holdUploadLock(videoId, storeKey);
        },
        onLinkTaken: () => patchUploadSession(storeKey, { isLinkTaken: true }),
      }),
    [lessonId, readFields, storeKey],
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
  const pickFile = useCallback(
    (picked: File) => {
      // Файл стартует всегда: кривая ссылка с ним не уходит (toRecordingFields), а ошибка
      // на поле открыта. «Бросил и свободен» важнее опечатки в необязательном поле.
      checkUrlNow();
      setFile(picked);
      patchUploadSession(storeKey, { isLinkTaken: false });
      setReadyText(null);
      setAnnouncement(STARTED_ANNOUNCEMENT);
      selectFile(picked);
    },
    [selectFile, storeKey, checkUrlNow],
  );

  // «Отменить»: загрузка снимается и на сервере — иначе недокачанный файл висел бы там
  // до уборщика. Идёт ли она ещё в этой вкладке, знает реестр замков.
  const cancelUpload = useCallback(() => {
    // После сбоя замок уже отпущен, id помнит сессия: «Убрать загрузку» снимает и её.
    const videoId = runningUploadId(storeKey) ?? readUploadSession(storeKey).videoId;
    reset();
    setAnnouncement('');
    patchUploadSession(storeKey, { videoId: null, isLinkTaken: false });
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
  const isLinkTaken = readUploadSession(storeKey).isLinkTaken;
  const { state } = upload;

  return {
    title,
    url,
    setTitle: fields.setTitle,
    setUrl: fields.setUrl,
    urlError: fields.urlError,
    checkUrl: fields.markUrlChecked,
    /** Что вернул сервер после перезагрузки вкладки (ADR-0212). */
    restored: fields,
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
    /** Все части приняты, а в занятие запись не встала: можно повторить `complete`. */
    isNotBound: state.phase === 'failed' && isAssemblingFile(state) && !isLinkTaken,
    byLink,
  };
}

export type UseRecordingFormResult = ReturnType<typeof useRecordingForm>;
