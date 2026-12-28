// Карточка «загрузка записи остановилась» (ADR-0209): учитель закрыл вкладку или потерял
// связь, на сервере лежат принятые части. Выбрать тот же файл — загрузка продолжится с
// этого места; другой файл — спрашиваем, не ошибся ли он, и только потом начинаем заново.
// Если загрузку ведёт другая вкладка, кнопок нет: две загрузки одного файла сломали бы друг
// друга. Карточка стоит на месте зоны выбора файла: главное действие на экране одно.
import { useState, type CSSProperties } from 'react';
import {
  EXAM_VIDEO_CONTENT_TYPES,
  type PendingRecordingUploadDto,
} from '@xuanxue/shared';
import { cardSurfaceStyle } from '../components/listCardStyles';
import { Button } from '../components/Button';
import { FilePickerButton } from '../components/FilePickerButton';
import { RichText } from '../components/RichText';
import { TextLinkButton } from '../components/TextLinkButton';
import { useFileDrop } from '../video-upload/useFileDrop';
import { PERCENT_SIGN } from '../video-upload/uploadProgressText';
import { isDifferentFile, pendingUploadPercent } from './pendingRecordingUpload';

const OTHER_TAB_TEXT =
  'Эта запись загружается в другой вкладке. **Дождитесь её там** или закройте ту вкладку.';
const OTHER_FILE_TEXT = 'Это другой файл. Начать его загрузку заново?';
const PICK_LABEL = 'Выбрать файл';
const REMOVE_LABEL = 'Убрать загрузку';
const RESTART_LABEL = 'Начать заново';
const PICK_OTHER_LABEL = 'Выбрать другой';

const cardStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: 10,
  padding: 16,
  ...cardSurfaceStyle,
  borderRadius: 'var(--radius-block)',
};
const textStyle: CSSProperties = { margin: 0 };
const refusalStyle: CSSProperties = { margin: 0, fontSize: 14, color: 'var(--danger)' };
const errorStyle: CSSProperties = { margin: 0, fontSize: 14, color: 'var(--danger)' };

interface RecordingResumeCardProps {
  upload: PendingRecordingUploadDto;
  isElsewhere: boolean;
  removeError: string | null;
  /** Файл, с которого начать (или продолжить) загрузку. */
  onFile: (file: File) => void;
  onRemove: (videoId: string) => Promise<void>;
  /** То же перед стартом другого файла («Начать заново»). */
  onReplace: (videoId: string) => Promise<void>;
}

export function RecordingResumeCard({
  upload,
  isElsewhere,
  removeError,
  onFile,
  onRemove,
  onReplace,
}: RecordingResumeCardProps) {
  const [otherFile, setOtherFile] = useState<File | null>(null);
  const stoppedText = `Загрузка записи остановилась на **${pendingUploadPercent(upload)}${PERCENT_SIGN}**. Выберите тот же файл — продолжим с этого места`;

  function handlePick(file: File): void {
    if (isDifferentFile(upload, file)) setOtherFile(file);
    else onFile(file);
  }
  // Файл бросают и сюда: промах мимо кнопки не должен открыть видео вместо кабинета.
  const drop = useFileDrop({
    acceptedTypes: EXAM_VIDEO_CONTENT_TYPES,
    onFile: handlePick,
  });
  // Старую загрузку убираем до новой: иначе недокачанный файл висел бы на сервере до уборщика.
  async function restart(file: File): Promise<void> {
    await onReplace(upload.id);
    setOtherFile(null);
    onFile(file);
  }

  if (isElsewhere) {
    return (
      <div style={cardStyle}>
        <p style={textStyle}>
          <RichText text={OTHER_TAB_TEXT} />
        </p>
      </div>
    );
  }
  return (
    <div style={cardStyle} {...drop.handlers}>
      {drop.rejection && (
        <p role="alert" style={refusalStyle}>
          {drop.rejection}
        </p>
      )}
      {otherFile ? (
        <>
          <p style={textStyle}>{OTHER_FILE_TEXT}</p>
          <Button variant="primary" onClick={() => void restart(otherFile)}>
            {RESTART_LABEL}
          </Button>
          <TextLinkButton onClick={() => setOtherFile(null)}>
            {PICK_OTHER_LABEL}
          </TextLinkButton>
        </>
      ) : (
        <>
          <p style={textStyle}>
            <RichText text={stoppedText} />
          </p>
          <FilePickerButton
            label={PICK_LABEL}
            accept={EXAM_VIDEO_CONTENT_TYPES.join(',')}
            pending={false}
            variant="primary"
            onFile={handlePick}
          />
          <TextLinkButton onClick={() => void onRemove(upload.id)} danger>
            {REMOVE_LABEL}
          </TextLinkButton>
        </>
      )}
      {removeError && (
        <p role="alert" style={errorStyle}>
          {removeError}
        </p>
      )}
    </div>
  );
}
