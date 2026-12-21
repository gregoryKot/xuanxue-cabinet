// Секция «Запись» на странице занятия (docs/PLAN.md §6 п.3, §18; ADR-0207): учитель бросает
// файл — дальше всё само: загрузка идёт в фоне, запись встаёт в занятие и появляется в
// списке. Название и ссылка для каналов необязательны и спрятаны: без них запись видна в
// кабинете. Объяснение «что будет дальше» стоит прямо в зоне (CLAUDE.md «Каждая фича
// объясняет откуда это и зачем»).
import { useCallback, type CSSProperties } from 'react';
import {
  EXAM_VIDEO_CONTENT_TYPES,
  LESSON_LIMITS,
  LESSON_VIDEO_LIMITS,
  type RecordingDto,
} from '@xuanxue/shared';
import { Button } from '../components/Button';
import { Field, inputStyle } from '../components/Field';
import { RichText } from '../components/RichText';
import { VideoDropZone } from '../video-upload/VideoDropZone';
import { RecordingList } from './RecordingList';
import { RecordingResumeCard } from './RecordingResumeCard';
import { RecordingUploadRow } from './RecordingUploadRow';
import { usePendingRecordingUploads } from './usePendingRecordingUploads';
import { useRecordingForm } from './useRecordingForm';

const BYTES_IN_MB = 1024 * 1024;
const MAX_MB = LESSON_VIDEO_LIMITS.maxBytes / BYTES_IN_MB;

const DROP_TEXT = 'Перетащите файл записи сюда';
const PICK_LABEL = 'Выбрать файл записи';
const ZONE_HINT = `Запись появится в занятии сама. До **${MAX_MB} МБ**`;
const DETAILS_SUMMARY = 'Название и ссылка для каналов — необязательно';
// Рассылка в каналы идёт по ссылке: публикаций по файлу ещё нет (PLAN §18, слой 2).
const CHANNELS_HINT = 'Без ссылки запись видна **только в кабинете**.';
const ADD_BY_LINK_LABEL = 'Добавить запись по ссылке';

const sectionStyle: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 10 };
const hintStyle: CSSProperties = { margin: 0, fontSize: 13, color: 'var(--ink-soft)' };
const detailsStyle: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 10 };
const summaryStyle: CSSProperties = {
  minHeight: 44,
  display: 'flex',
  alignItems: 'center',
};

interface RecordingSectionProps {
  lessonId: string;
  recordings: RecordingDto[];
  /** Новый список записей занятия: его отдаёт сервер в ответ на загрузку и на ссылку. */
  onRecordings: (recordings: RecordingDto[]) => void;
  /** Название занятия для плашки загрузки (lessonUploadLabel.ts). */
  uploadLabel: string;
}

export function RecordingSection({
  lessonId,
  recordings,
  onRecordings,
  uploadLabel,
}: RecordingSectionProps) {
  const pending = usePendingRecordingUploads(lessonId);
  const { reload } = pending;
  const refreshPending = useCallback(() => void reload(), [reload]);
  const form = useRecordingForm(lessonId, onRecordings, uploadLabel, refreshPending);
  const isIdle = !form.isUploading && form.upload.state.phase !== 'failed';

  return (
    <section style={sectionStyle}>
      <h3 style={{ margin: 0, fontSize: 15 }}>Запись</h3>

      <RecordingList recordings={recordings} lessonId={lessonId} />

      <p className="xuanxue-sr-only" aria-live="polite">
        {form.announcement}
      </p>
      {form.readyText && (
        <p style={{ margin: 0 }}>
          <RichText text={form.readyText} />
        </p>
      )}
      <RecordingUploadRow form={form} />
      {pending.pending && isIdle && (
        <RecordingResumeCard
          upload={pending.pending}
          isElsewhere={pending.isElsewhere}
          removeError={pending.removeError}
          onFile={form.pickFile}
          onRemove={pending.remove}
        />
      )}
      {!form.isUploading && !(pending.pending && isIdle) && (
        <VideoDropZone
          dropText={DROP_TEXT}
          label={PICK_LABEL}
          acceptedTypes={EXAM_VIDEO_CONTENT_TYPES}
          onFile={form.pickFile}
        >
          <p style={hintStyle}>
            <RichText text={ZONE_HINT} />
          </p>
        </VideoDropZone>
      )}

      <details style={detailsStyle} open={form.urlError !== null || undefined}>
        <summary style={summaryStyle}>{DETAILS_SUMMARY}</summary>
        <p style={hintStyle}>
          <RichText text={CHANNELS_HINT} />
        </p>
        <Field label="Название записи" hint="Необязательно">
          <input
            style={inputStyle}
            maxLength={LESSON_LIMITS.recordingTitle}
            value={form.title}
            onChange={(e) => form.setTitle(e.target.value)}
          />
        </Field>
        <Field
          label="Ссылка на запись"
          hint="Для каналов: ученики откроют её по ссылке"
          error={form.urlError ?? form.byLink.error ?? undefined}
        >
          <input
            style={inputStyle}
            value={form.url}
            onChange={(e) => form.setUrl(e.target.value)}
            placeholder="https://…"
          />
        </Field>
        {form.url.trim() !== '' && !form.isUploading && (
          <Button
            type="button"
            variant="secondary"
            pending={form.byLink.isPending}
            onClick={() => void form.byLink.add()}
          >
            {ADD_BY_LINK_LABEL}
          </Button>
        )}
      </details>
    </section>
  );
}
