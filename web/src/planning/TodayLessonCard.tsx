// Крупная карточка «Сегодня» на «Занятиях» (макет 1c-planning.html,
// docs/adr/0043) — своя карточка с тенью, а не строка списка: ровно две (или
// сколько есть сегодня) стоят рядом сеткой `.xuanxue-today-grid`
// (TodaySection.tsx). Рубрика совмещает день, время и статус времени
// (lib/lessonCountdown.ts) — «Сегодня, 19:00 · через 4 часа»; для карточки
// ближайшего занятия другого дня (сегодня пусто) счёт в часах не показываем
// (lessonCountdownLabel сам возвращает `null` для не-сегодня).
//
// Текст и цвет статуса рассылки — общий с LessonCard.tsx (бейдж и ссылка
// отменённой вынесены в LessonBroadcastBadge.tsx, jscpd поймал дубль).
// Точного времени отправки в LessonDto нет (только статус), поэтому «Ссылка
// ушла в 06:30» из макета мы не показываем — это придумало бы факт, которого
// кабинет не знает (см. отчёт PR).
import type { CSSProperties } from 'react';
import { classDisplayName, type LessonDto } from '@xuanxue/shared';
import { cardSurfaceStyle } from '../components/listCardStyles';
import { capitalize, relativeDayLabel } from '../lib/relativeDay';
import { formatTime } from '../lib/formatDate';
import { lessonCountdownLabel } from '../lib/lessonCountdown';
import { ClassPlace } from '../schedule/ClassPlace';
import { CancelledBroadcastLink, LessonBroadcastBadge } from './LessonBroadcastBadge';
import { visibleLessonBroadcast } from './lessonBroadcastStatus';
import type { LessonClass } from './LessonCard';

const cardStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  // 6, а не 4: под крупным названием четыре пикселя почти не
  // читаются, и строка темы липла к заголовку (отзыв владельца 2026-09-19).
  gap: 6,
  width: '100%',
  minHeight: 44,
  padding: '18px 20px',
  borderRadius: 'var(--radius-block)',
  ...cardSurfaceStyle,
  font: 'inherit',
  textAlign: 'left',
  cursor: 'pointer',
};
const titleStyle: CSSProperties = {
  fontFamily: 'var(--font-display)',
  fontSize: 22,
  fontWeight: 700,
  color: 'var(--ink)',
};
const descriptionStyle: CSSProperties = { fontSize: 14, color: 'var(--ink-soft)' };
// Своего отступа сверху не нужно: зазор колонки (cardStyle.gap) уже общий.
const statusStyle: CSSProperties = { fontSize: 13 };

interface TodayLessonCardProps {
  lesson: LessonDto;
  cls: LessonClass | undefined;
  onSelect: () => void;
  /** Пояс и «сейчас» — тестам нужны фиксированные (CI гоняет vitest ещё и под
   * TZ=Australia/Sydney, CLAUDE.md «Время»); карточке на экране подходят
   * браузерный пояс и текущий момент. */
  timeZone?: string;
  nowIso?: string;
}

// Ссылка «почему» — подпись под карточкой: отступ сверху отделяет её от края
// карточки, слева — выравнивает с текстом внутри неё.
const whyLinkStyle: CSSProperties = { padding: '8px 4px 0' };

export function TodayLessonCard({
  lesson,
  cls,
  onSelect,
  timeZone,
  nowIso,
}: TodayLessonCardProps) {
  const now = nowIso ?? new Date().toISOString();
  const cancelled = lesson.status === 'cancelled';
  const broadcast = visibleLessonBroadcast(lesson.broadcast, cls?.format);

  const day = capitalize(relativeDayLabel(lesson.startsAt, now, timeZone));
  const time = formatTime(lesson.startsAt, timeZone);
  const countdown = lessonCountdownLabel(lesson.startsAt, now, timeZone);
  const eyebrow = countdown ? `${day}, ${time} · ${countdown}` : `${day}, ${time}`;

  return (
    <div>
      <button
        type="button"
        style={{ ...cardStyle, color: cancelled ? 'var(--ink-soft)' : 'inherit' }}
        onClick={onSelect}
      >
        <span className="xuanxue-eyebrow">{eyebrow}</span>
        <span style={titleStyle}>{cls ? classDisplayName(cls) : '—'}</span>
        {cls && <ClassPlace format={cls.format} location={cls.location} />}
        <span style={descriptionStyle}>
          {lesson.topic || 'Тема не задана'}
          {cancelled && ' · Отменено'}
          {lesson.recordings.length > 0 && ' · запись есть'}
        </span>
        <LessonBroadcastBadge broadcast={broadcast} style={statusStyle} />
      </button>
      {broadcast?.status === 'cancelled' && (
        <CancelledBroadcastLink style={whyLinkStyle} />
      )}
    </div>
  );
}
