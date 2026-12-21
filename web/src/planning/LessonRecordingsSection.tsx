// Секция «Записи» + материалы под ней (ADR-0056) — вынесена из
// LessonEditorForm.tsx, чтобы форма уложилась в храповик размера после
// подключения черновика (ADR-0052, дополнение 2026-09-21, HIGH). Логики
// внутри нет — просто группировка двух уже существующих секций под общим
// отступом.
import type { RecordingDto } from '@xuanxue/shared';
import { editorSectionStyle } from '../components/editorLayout';
import { LessonMaterialsSection } from './LessonMaterialsSection';
import { RecordingSection } from './RecordingSection';

interface LessonRecordingsSectionProps {
  lessonId: string;
  recordings: RecordingDto[];
  onRecordings: (recordings: RecordingDto[]) => void;
  uploadLabel: string;
}

export function LessonRecordingsSection({
  lessonId,
  recordings,
  onRecordings,
  uploadLabel,
}: LessonRecordingsSectionProps) {
  return (
    <div style={editorSectionStyle}>
      <RecordingSection
        lessonId={lessonId}
        recordings={recordings}
        onRecordings={onRecordings}
        uploadLabel={uploadLabel}
      />
      {/* Материалы — сразу под записью (ADR-0056): «что было во вторник»
          собрано в одном месте. Свою волосяную линию сверху секция несёт
          сама (editorSectionStyle внутри неё). */}
      <LessonMaterialsSection lessonId={lessonId} />
    </div>
  );
}
