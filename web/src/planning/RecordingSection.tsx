// Секция «Запись» на странице занятия (docs/PLAN.md §6 п.3, §18; ADR-0207): учитель бросает
// файл — дальше всё само: загрузка идёт в фоне, запись встаёт в занятие и появляется в
// списке. Название и ссылка для каналов необязательны и спрятаны: без ссылки в каналы
// уходит наша ссылка без входа (ADR-0212). Объяснение «что будет дальше», включая пост,
// стоит прямо в зоне (CLAUDE.md «Каждая фича объясняет откуда это и зачем»).
import { useCallback, useEffect, useRef, type CSSProperties } from 'react';
import {
  EXAM_VIDEO_CONTENT_TYPES,
  LESSON_VIDEO_LIMITS,
  type RecordingDto,
} from '@xuanxue/shared';
import { RichText } from '../components/RichText';
import { VideoDropZone } from '../video-upload/VideoDropZone';
import { useBlockFileNavigation } from '../video-upload/useBlockFileNavigation';
import { RecordingFieldsBlock } from './RecordingFieldsBlock';
import { RecordingList } from './RecordingList';
import { RecordingResumeCard } from './RecordingResumeCard';
import { RecordingUploadRow } from './RecordingUploadRow';
import { usePendingRecordingUploads } from './usePendingRecordingUploads';
import { useRecordingForm } from './useRecordingForm';

const BYTES_IN_MB = 1024 * 1024;
const MAX_MB = LESSON_VIDEO_LIMITS.maxBytes / BYTES_IN_MB;

const DROP_TEXT = 'Перетащите файл записи сюда';
const PICK_LABEL = 'Выбрать файл записи';
// Про пост — здесь, а не только в свёрнутом блоке: файл бросают, не раскрывая его.
const ZONE_HINT =
  'Запись появится в занятии сама и уйдёт постом в каналы группы. Своей ссылки нет — ' +
  'в посте будет ссылка на файл, она открывается **без входа**. Есть своя — впишите её ' +
  `ниже до файла. До **${MAX_MB} МБ**`;

const sectionStyle: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 10 };
const hintStyle: CSSProperties = { margin: 0, fontSize: 14, color: 'var(--ink-soft)' };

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
  const hasResumeCard = pending.pending !== null && isIdle;
  // После перезагрузки вкладки название и ссылка есть только на сервере: возвращаем их в
  // поля вместе с карточкой, иначе повторный старт стёр бы их там (ADR-0212). Пока идёт
  // проверка замка и пока загрузку ведёт другая вкладка, не трогаем.
  const restorable =
    pending.isCheckingLock || pending.isElsewhere ? null : pending.pending;
  const { restore } = form.restored;
  useEffect(() => {
    if (restorable) restore(restorable);
  }, [restorable, restore]);
  useBlockFileNavigation();
  const headingRef = useFocusAfterUploadStep(form.isUploading, form.readyText);

  return (
    <section style={sectionStyle}>
      <h3 ref={headingRef} tabIndex={-1} style={{ margin: 0, fontSize: 16 }}>
        Запись
      </h3>

      <RecordingList recordings={recordings} lessonId={lessonId} />

      <p className="xuanxue-sr-only" aria-live="polite">
        {form.announcement}
      </p>
      {form.readyText && (
        <p role="status" style={{ margin: 0 }}>
          <RichText text={form.readyText} />
        </p>
      )}
      <RecordingUploadRow form={form} />
      {pending.pending && hasResumeCard && !pending.isCheckingLock && (
        <RecordingResumeCard
          upload={pending.pending}
          isElsewhere={pending.isElsewhere}
          removeError={pending.removeError}
          onFile={form.pickFile}
          onRemove={pending.remove}
        />
      )}
      {!form.isUploading && !form.isNotBound && !hasResumeCard && (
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

      <RecordingFieldsBlock form={form} />
    </section>
  );
}

// Зона и строка загрузки сменяют друг друга, и фокус клавиатуры падает на <body>: страница
// начинается с начала. Возвращаем его на заголовок секции, но только если он потерян, а не
// стоит в поле, где учитель печатает название.
function useFocusAfterUploadStep(isUploading: boolean, readyText: string | null) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const isFirstRender = useRef(true);
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    const active = document.activeElement;
    if (!active || active === document.body) headingRef.current?.focus();
  }, [isUploading, readyText]);
  return headingRef;
}
