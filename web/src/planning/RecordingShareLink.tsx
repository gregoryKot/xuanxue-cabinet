// Ссылка на запись без входа (ADR-0204) под плеером записи на странице занятия.
// Открывает её учитель или рассылка записи только файлом (ADR-0212). Сначала объяснение, зачем это, потом одно главное действие. Открытая
// ссылка — готовый адрес, «Скопировать» и число запусков просмотра.
import { useState, type CSSProperties } from 'react';
import { formatShareViews, publicRecordingPath } from '@xuanxue/shared';
import { useCopyText } from '../broadcasts/useCopyText';
import { Button } from '../components/Button';
import { CopyButton } from '../components/CopyButton';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Field, inputStyle } from '../components/Field';
import { LoadErrorBanner } from '../components/LoadErrorBanner';
import { RichText } from '../components/RichText';
import { dangerNoteStyle, noteStyle } from '../components/screenLayout';
import { Skeleton } from '../components/Skeleton';
import { useRecordingShareLink } from './useRecordingShareLink';
import { useShareLinkFeedback } from './useShareLinkFeedback';

const EXPLANATION =
  'Ссылка, по которой запись откроется **без входа в кабинет** и без YouTube. ' +
  'Её можно отправить в любой чат.';
const OPEN_LABEL = 'Открыть доступ по ссылке';
// Не «Ссылка на запись»: так уже подписано поле внешней ссылки в форме записи.
const FIELD_LABEL = 'Ссылка без входа';
const CLOSE_LABEL = 'Закрыть доступ';
const CLOSE_CONFIRM_TITLE = 'Закрыть доступ по ссылке?';
const CLOSE_CONFIRM_MESSAGE =
  'Ссылка перестанет открываться. Тот, кто смотрит прямо сейчас, ' +
  'досмотрит ещё **до часа**.';
const POSTED_NOTE = 'Эта ссылка стоит в посте о записи для каналов группы.';
const CLOSE_POSTED_WARNING =
  ' Из поста в каналах она тоже перестанет открываться. Открыть заново получится только ' +
  '**с другим адресом**, пост сам не поправится.';
const STALE_POST_NOTE =
  'В посте о записи для каналов группы стоит прежняя ссылка, она **не открывается**. ' +
  'Скопируйте эту и отправьте в канал сами.';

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
  const feedback = useShareLinkFeedback(link.open, link.close, isConfirmingClose);

  if (link.loadError) {
    return (
      <LoadErrorBanner message={link.loadError} onRetry={() => void link.reload()} />
    );
  }
  if (link.loading || !link.share) return <Skeleton h={44} radius={8} />;

  const { token, views, inChannelPost, hasStaleChannelPost } = link.share;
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
            ref={feedback.openButtonRef}
            onClick={() => void feedback.handleOpen()}
            style={{ alignSelf: 'flex-start' }}
          >
            {OPEN_LABEL}
          </Button>
        </>
      ) : (
        <>
          <Field label={FIELD_LABEL}>
            <input
              ref={feedback.fieldRef}
              readOnly
              style={inputStyle}
              value={url}
              onFocus={(e) => e.currentTarget.select()}
            />
          </Field>
          <div style={rowStyle}>
            <CopyButton
              copied={copy.copied}
              onCopy={() => copy.copy(url)}
              variant="primary"
            />
            <Button
              variant="secondary"
              pending={link.pending}
              onClick={() => setIsConfirmingClose(true)}
            >
              {CLOSE_LABEL}
            </Button>
          </div>
          {inChannelPost && <p style={noteStyle}>{POSTED_NOTE}</p>}
          {hasStaleChannelPost && (
            <p style={dangerNoteStyle}>
              <RichText text={STALE_POST_NOTE} />
            </p>
          )}
          <p style={noteStyle}>{formatShareViews(views)}</p>
        </>
      )}
      {/* Область стоит всегда, пока блок на экране: скринридер объявляет текст,
          вписанный в уже существующий элемент, а не появившийся вместе с ним. */}
      <p role="status" className="xuanxue-sr-only">
        {feedback.announcement}
      </p>
      {(link.actionError ?? copy.error) && (
        <p role="alert" style={dangerNoteStyle}>
          {link.actionError ?? copy.error}
        </p>
      )}
      {isConfirmingClose && (
        <ConfirmDialog
          title={CLOSE_CONFIRM_TITLE}
          message={CLOSE_CONFIRM_MESSAGE + (inChannelPost ? CLOSE_POSTED_WARNING : '')}
          confirmLabel={CLOSE_LABEL}
          pending={link.pending}
          onConfirm={feedback.handleClose}
          onCancel={() => setIsConfirmingClose(false)}
        />
      )}
    </div>
  );
}
