// Строка загрузки записи в форме занятия (ADR-0207): полоса с процентом и «осталось около
// N минут», «Можно пользоваться кабинетом…», «Отменить». Если все части дошли, а в занятие
// запись не встала, — «Повторить»: части на сервере, заново их грузить не надо.
// Только вёрстка по состоянию хука (useRecordingForm.ts).
import type { CSSProperties } from 'react';
import { EXAM_VIDEO_CONTENT_TYPES } from '@xuanxue/shared';
import { Button } from '../components/Button';
import { FilePickerButton } from '../components/FilePickerButton';
import { RichText } from '../components/RichText';
import { TextLinkButton } from '../components/TextLinkButton';
import { VideoUploadProgress } from '../video-upload/VideoUploadProgress';
import type { UseRecordingFormResult } from './useRecordingForm';

const STAY_ON_TAB_HINT =
  'Можно пользоваться кабинетом. **Не закрывайте вкладку** и не блокируйте экран телефона.';
const NOT_BOUND_TEXT =
  'Файл загружен, но в занятие не встал. Нажмите «Повторить» — **заново грузить не придётся**.';
const NOT_BOUND_RESELECT_TEXT =
  'Файл загружен, но в занятие не встал. Выберите тот же файл — **заново грузить не придётся**.';
const RETRY_LABEL = 'Повторить';
const RESELECT_LABEL = 'Выбрать файл';
const REMOVE_LABEL = 'Убрать загрузку';

const rowStyle: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 8 };
const nameStyle: CSSProperties = { margin: 0, fontSize: 14, fontWeight: 600 };
const textStyle: CSSProperties = { margin: 0, fontSize: 14 };

export function RecordingUploadRow({ form }: { form: UseRecordingFormResult }) {
  const { upload, retryFile } = form;
  const { state } = upload;
  if (state.phase === 'idle' || state.phase === 'done') return null;

  return (
    <div style={rowStyle}>
      {upload.fileName && state.phase !== 'cancelled' && (
        <p style={nameStyle}>{upload.fileName}</p>
      )}
      {form.isNotBound ? (
        <>
          <p role="alert" style={textStyle}>
            <RichText text={retryFile ? NOT_BOUND_TEXT : NOT_BOUND_RESELECT_TEXT} />
          </p>
          {retryFile ? (
            <Button variant="primary" onClick={() => upload.selectFile(retryFile)}>
              {RETRY_LABEL}
            </Button>
          ) : (
            <FilePickerButton
              label={RESELECT_LABEL}
              accept={EXAM_VIDEO_CONTENT_TYPES.join(',')}
              pending={false}
              variant="primary"
              onFile={upload.selectFile}
            />
          )}
          <TextLinkButton onClick={form.cancelUpload} danger>
            {REMOVE_LABEL}
          </TextLinkButton>
        </>
      ) : (
        <VideoUploadProgress
          state={state}
          onCancel={form.cancelUpload}
          onResume={upload.resumeNow}
          onSkipCompression={upload.skipCompression}
          stayHint={STAY_ON_TAB_HINT}
        />
      )}
    </div>
  );
}
