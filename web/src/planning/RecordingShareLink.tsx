// Ссылка на запись без входа (ADR-0204) под плеером записи на странице занятия.
// Закрыта по умолчанию: учитель сам решает, открывать ли файл всему, у кого есть
// адрес. Сначала объяснение, зачем это, потом одно главное действие. Открытая
// ссылка — готовый адрес, «Скопировать» и число запусков просмотра.
import { useState, type CSSProperties } from 'react';
import { formatShareViews, publicRecordingPath } from '@xuanxue/shared';
import { useCopyText } from '../broadcasts/useCopyText';
import { Button } from '../components/Button';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Field, inputStyle } from '../components/Field';
import { LoadErrorBanner } from '../components/LoadErrorBanner';
import { RichText } from '../components/RichText';
import { dangerNoteStyle, noteStyle } from '../components/screenLayout';
import { Skeleton } from '../components/Skeleton';
import { useRecordingShareLink } from './useRecordingShareLink';

const EXPLANATION =
  'Ссылка, по которой запись откроется **без входа в кабинет** и без YouTube. ' +
  'Её можно отправить в любой чат.';
const OPEN_LABEL = 'Открыть доступ по ссылке';
const FIELD_LABEL = 'Ссылка на запись';
const COPY_LABEL = 'Скопировать';
const COPIED_LABEL = 'Скопировано';
const CLOSE_LABEL = 'Закрыть доступ';
const CLOSE_CONFIRM_TITLE = 'Закрыть доступ по ссылке?';
const CLOSE_CONFIRM_MESSAGE =
  'Ссылка перестанет открываться. Тот, кто смотрит прямо сейчас, ' +
  'досмотрит ещё **до часа**.';

const blockStyle: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 8 };
const rowStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 10,
};

interface RecordingShareLinkProps {
  videoId: string;
  lessonId: string;
}

export function RecordingShareLink({ videoId, lessonId }: RecordingShareLinkProps) {
  const link = useRecordingShareLink(videoId, lessonId);
  const copy = useCopyText();
  const [isConfirmingClose, setIsConfirmingClose] = useState(false);

  if (link.loadError) {
    return (
      <LoadErrorBanner message={link.loadError} onRetry={() => void link.reload()} />
    );
  }
  if (link.loading || !link.share) return <Skeleton h={44} radius={8} />;

  const { token, views } = link.share;
  const url = token ? `${window.location.origin}${publicRecordingPath(token)}` : null;

  return (
    <div style={blockStyle}>
      {url === null ? (
        <>
          <p style={noteStyle}>
            <RichText text={EXPLANATION} />
          </p>
          <Button
            variant="secondary"
            pending={link.pending}
            onClick={() => void link.open()}
            style={{ alignSelf: 'flex-start' }}
          >
            {OPEN_LABEL}
          </Button>
        </>
      ) : (
        <>
          <Field label={FIELD_LABEL}>
            <input
              readOnly
              style={inputStyle}
              value={url}
              onFocus={(e) => e.currentTarget.select()}
            />
          </Field>
          <div style={rowStyle}>
            <Button onClick={() => void copy.copy(url)}>{COPY_LABEL}</Button>
            <Button
              variant="secondary"
              pending={link.pending}
              onClick={() => setIsConfirmingClose(true)}
            >
              {CLOSE_LABEL}
            </Button>
            {/* Живая область стоит всегда: скринридер объявляет текст, который
                в неё вписали, а не только что появившийся элемент. */}
            <span role="status" style={noteStyle}>
              {copy.copied ? COPIED_LABEL : ''}
            </span>
          </div>
          <p style={noteStyle}>{formatShareViews(views)}</p>
        </>
      )}
      {(copy.error ?? link.actionError) && (
        <p role="alert" style={dangerNoteStyle}>
          {copy.error ?? link.actionError}
        </p>
      )}
      {isConfirmingClose && (
        <ConfirmDialog
          title={CLOSE_CONFIRM_TITLE}
          message={CLOSE_CONFIRM_MESSAGE}
          confirmLabel={CLOSE_LABEL}
          pending={link.pending}
          onConfirm={link.close}
          onCancel={() => setIsConfirmingClose(false)}
        />
      )}
    </div>
  );
}
