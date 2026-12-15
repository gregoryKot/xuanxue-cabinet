// Раздел «Статистика» на странице экзамена. Свёрнут: запрос считает работы
// всех учеников и тяжёлый, поэтому не уходит, пока учитель не нажал «Показать
// статистику». Сам блок — ленивый чанк (React.lazy), в стартовый бандл не
// входит (CLAUDE.md «Фронтенд»: размер). Кнопка внутри формы — type="button"
// (Button по умолчанию), иначе нажатие отправило бы форму.
import { lazy, Suspense, useState } from 'react';
import { Button } from '../../components/Button';
import { SkeletonLines } from '../../components/Skeleton';
import { editorSectionStyle } from '../../components/editorLayout';

const ExamStats = lazy(() =>
  import('./ExamStats').then((loaded) => ({ default: loaded.ExamStats })),
);

const SHOW_LABEL = 'Показать статистику';
const HIDE_LABEL = 'Скрыть статистику';
const sectionBodyStyle = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 12,
  alignItems: 'center',
  justifyContent: 'space-between',
} as const;

export function ExamStatsSection({ examId }: { examId: string }) {
  const [open, setOpen] = useState(false);

  return (
    <div style={editorSectionStyle}>
      <div style={sectionBodyStyle}>
        <span className="xuanxue-eyebrow">Статистика</span>
        <Button variant="secondary" onClick={() => setOpen((value) => !value)}>
          {open ? HIDE_LABEL : SHOW_LABEL}
        </Button>
      </div>
      {open && (
        <div style={{ marginTop: 16 }}>
          <Suspense fallback={<SkeletonLines widths={['60%', '90%', '75%']} />}>
            <ExamStats examId={examId} />
          </Suspense>
        </div>
      )}
    </div>
  );
}
