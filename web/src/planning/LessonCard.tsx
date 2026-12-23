// Строка занятия внутри общей карточки дня (LessonDayGroup.tsx, макет
// 1c-planning.html, docs/adr/0043) — колонка времени, крупное название и
// тема под ним, статус рассылки справа. Список дня теперь одна карточка
// (обёртка — LessonDayGroup.tsx, `--radius-block`, `overflow: hidden`),
// поэтому строка не несёт свой фон и тень — только паддинг и волосяная линия
// снизу (проп `isLast`), тот же приём, что у ExamCard.tsx/BroadcastCard.tsx.
//
// `id="lesson-{id}"` на `<li>` — якорь для внешней ссылки на конкретное
// занятие (бот, уведомление, useScrollToHash.ts). Карточки «Сегодня»
// (TodayLessonCard.tsx) показывают часть этих же занятий ещё раз без якоря —
// два элемента с одним `id` в HTML невалидны, поэтому там его нет вовсе.
//
// Теги даты (ADR-0075) — строкой пилюль под кнопкой, не внутри неё: каждая
// ведёт на экран тега (TagPillLinks.tsx), а <a> внутри <button> невалиден и
// недоступен (CLAUDE.md «Доступность»).
import type { CSSProperties } from 'react';
import { classDisplayName, type ClassDto, type LessonDto } from '@xuanxue/shared';
import { TagPillLinks } from '../components/TagPillLinks';
import { formatTime } from '../lib/formatDate';
import { ClassPlace } from '../schedule/ClassPlace';
import { CancelledBroadcastLink, LessonBroadcastBadge } from './LessonBroadcastBadge';
import { visibleLessonBroadcast } from './lessonBroadcastStatus';

const TAGS_GROUP_LABEL = 'Теги занятия';
const TIME_COLUMN_WIDTH_PX = 56;
const ROW_PADDING_X_PX = 20;
const ROW_GAP_PX = 18;

const rowButtonStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: ROW_GAP_PX,
  width: '100%',
  minHeight: 44,
  padding: `16px ${ROW_PADDING_X_PX}px`,
  border: 'none',
  background: 'transparent',
  font: 'inherit',
  textAlign: 'left',
  cursor: 'pointer',
};
const timeStyle: CSSProperties = {
  flexShrink: 0,
  width: TIME_COLUMN_WIDTH_PX,
  fontSize: 16,
  fontWeight: 500,
  fontVariantNumeric: 'tabular-nums',
};
// flex-колонка, а не просто блок: `contentStyle` — flex-элемент кнопки
// (`rowButtonStyle`), но сам flex-контейнером не становится, поэтому оба его
// ребёнка (`titleStyle` и `metaStyle`) остаются строчными `<span>` — а
// вертикальный отступ на строчном элементе браузер игнорирует. Из-за этого
// зазор не появлялся вовсе (не «мало», а «нет») — снимок владельца 2026-09-21,
// «Медитация чжи-гуаньТема не задана». Третья попытка развести название и
// тему (после двух правок отступа, которые ничего не меняли в разметке), —
// поэтому за неё отвечает тест. Тот же приём, что у карточки «Сегодня»
// (TodayLessonCard.tsx: `cardStyle` — колонка с `gap`).
const contentStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
  minWidth: 0,
  flex: 1,
};
const titleStyle: CSSProperties = {
  fontFamily: 'var(--font-display)',
  fontSize: 18,
  fontWeight: 600,
};
const metaStyle: CSSProperties = { fontSize: 14, color: 'var(--ink-soft)' };
const statusStyle: CSSProperties = { flexShrink: 0, fontSize: 13 };
// Ссылка «почему» стоит под текстом занятия: левый край — поля строки, колонка
// времени и промежуток (те же числа, что у rowButtonStyle и timeStyle).
const whyLinkStyle: CSSProperties = {
  padding: `0 ${ROW_PADDING_X_PX}px 14px ${ROW_PADDING_X_PX + TIME_COLUMN_WIDTH_PX + ROW_GAP_PX}px`,
  marginTop: -8,
};

/** Занятие расписания, к которому относится дата: название с группой и
 * место. Нет — класс не загрузился или удалён, строка пишет «—». */
export type LessonClass = Pick<ClassDto, 'title' | 'groupLabel' | 'format' | 'location'>;

interface LessonCardProps {
  lesson: LessonDto;
  cls: LessonClass | undefined;
  onSelect: () => void;
  /** Последняя строка карточки дня — без нижней волосяной линии
   * (LessonDayGroup.tsx, docs/adr/0043). */
  isLast?: boolean;
}

export function LessonCard({ lesson, cls, onSelect, isLast = false }: LessonCardProps) {
  const cancelled = lesson.status === 'cancelled';
  const broadcast = visibleLessonBroadcast(lesson.broadcast, cls?.format);

  return (
    <li
      id={`lesson-${lesson.id}`}
      style={{ borderBottom: isLast ? 'none' : '1px solid var(--panel)' }}
    >
      <button
        type="button"
        style={{ ...rowButtonStyle, color: cancelled ? 'var(--ink-soft)' : 'inherit' }}
        onClick={onSelect}
      >
        <span style={timeStyle}>{formatTime(lesson.startsAt)}</span>
        <span style={contentStyle}>
          <span style={titleStyle}>{cls ? classDisplayName(cls) : '—'}</span>
          {/* Где занятие — парк, зал или Zoom (просьба владельца 2026-10-02). */}
          {cls && <ClassPlace format={cls.format} location={cls.location} />}
          <span style={metaStyle}>
            {lesson.topic || 'Тема не задана'}
            {cancelled && ' · Отменено'}
            {lesson.recordings.length > 0 && ' · запись есть'}
          </span>
        </span>
        <LessonBroadcastBadge broadcast={broadcast} style={statusStyle} />
      </button>
      <TagPillLinks tags={lesson.tags} groupLabel={TAGS_GROUP_LABEL} />
      {broadcast?.status === 'cancelled' && (
        <CancelledBroadcastLink style={whyLinkStyle} />
      )}
    </li>
  );
}
