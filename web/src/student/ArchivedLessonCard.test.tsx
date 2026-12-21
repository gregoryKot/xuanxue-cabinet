// Строка занятия в архиве ученика (ТЗ docs/PLAN.md §14 слой 3.3) — своя
// проверка на каждый случай, без сети и без DI. По образцу
// StudentLessonCard.test.tsx: время — с фиксированным поясом, не поясом
// машины (CI гоняет vitest ещё и под TZ=Australia/Sydney).
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { MyArchivedLessonDto, MyMaterialDto } from '@xuanxue/shared';
import { ArchivedLessonCard } from './ArchivedLessonCard';

function makeMaterial(overrides: Partial<MyMaterialDto> = {}): MyMaterialDto {
  return {
    id: 'm1',
    title: 'Ван Пэйшэн, «Ба-гуа-чжан»',
    kind: 'book',
    classTitles: [],
    tags: [],
    url: 'https://example.com/book',
    ...overrides,
  };
}

const TZ = 'Asia/Jerusalem';

function makeLesson(overrides: Partial<MyArchivedLessonDto> = {}): MyArchivedLessonDto {
  return {
    id: 'l1',
    startsAt: '2026-09-08T16:00:00.000Z',
    classTitle: 'Тайцзицюань',
    groupLabel: 'Средняя группа',
    topic: 'Форма 24',
    status: 'scheduled',
    tags: [],
    recordings: [],
    materials: [],
    ...overrides,
  };
}

function renderCard(overrides: Partial<MyArchivedLessonDto> = {}) {
  return render(<ArchivedLessonCard lesson={makeLesson(overrides)} timeZone={TZ} />);
}

describe('ArchivedLessonCard — название, дата, тема', () => {
  it('заголовок строки — название занятия; дата в заданном поясе, группа и тема', () => {
    renderCard();
    expect(screen.getByText('Тайцзицюань')).toBeInTheDocument();
    expect(screen.getByText('Вт, 8 сентября, 19:00')).toBeInTheDocument();
    expect(screen.getByText('Средняя группа · Форма 24')).toBeInTheDocument();
  });

  it('ни группы, ни темы — строки метаданных нет вовсе', () => {
    renderCard({ groupLabel: '', topic: '' });
    expect(screen.getByText('Тайцзицюань')).toBeInTheDocument();
    expect(screen.queryByText('·')).not.toBeInTheDocument();
  });
});

describe('ArchivedLessonCard — записи', () => {
  // Сервер такие занятия не отдаёт (`GET /me/lessons/archive` фильтрует их,
  // ADR-0114) — если пустой список всё же придёт, карточка не должна
  // рисовать фантомный текст или ссылку вместо него.
  it('пустой список записей — ни строки, ни ссылки, только шапка занятия', () => {
    renderCard({ recordings: [] });
    expect(screen.getByText('Тайцзицюань')).toBeInTheDocument();
    expect(screen.queryByText('Записи нет')).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('запись со ссылкой — «Открыть запись» ведёт по адресу в новой вкладке', () => {
    renderCard({
      recordings: [{ title: 'Занятие целиком', url: 'https://cloud.example/rec' }],
    });
    const link = screen.getByRole('link', { name: 'Открыть запись' });
    expect(link).toHaveAttribute('href', 'https://cloud.example/rec');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noreferrer');
    expect(screen.getByText('Занятие целиком')).toBeInTheDocument();
  });

  it('запись без своего title — только «Открыть запись», без пустой подписи', () => {
    renderCard({ recordings: [{ url: 'https://cloud.example/rec' }] });
    expect(screen.getByRole('link', { name: 'Открыть запись' })).toBeInTheDocument();
  });

  // ADR-0100: запись смотрят не уходя из архива. Фрейм подставляется по
  // нажатию, ссылка «Открыть запись» остаётся рядом.
  it('запись на YouTube — кнопка плеера рядом со ссылкой', () => {
    renderCard({
      recordings: [{ title: 'Занятие целиком', url: 'https://youtu.be/dQw4w9WgXcQ' }],
    });

    expect(screen.getByRole('button', { name: 'Смотреть здесь' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Открыть запись' })).toBeInTheDocument();
  });

  it('запись на невстраиваемом хостинге — плеера нет, ссылка остаётся', () => {
    renderCard({ recordings: [{ url: 'https://cloud.example/rec' }] });

    expect(
      screen.queryByRole('button', { name: 'Смотреть здесь' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Открыть запись' })).toBeInTheDocument();
  });

  it('запись inTelegramOnly — не кнопка, а объяснение, мёртвой ссылки нет', () => {
    renderCard({ recordings: [{ title: 'В канале', inTelegramOnly: true }] });
    // ADR-0124: куда ушла запись — выделено акцентом, RichText рисует его
    // отдельным <strong>, полный текст проверяем через textContent абзаца.
    const explanation = screen.getByText(/Запись ушла/);
    expect(explanation).toHaveTextContent(
      'Запись ушла в канал школы — ищите её там под датой занятия.',
    );
    expect(screen.getByText('в канал школы').tagName).toBe('STRONG');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  // ADR-0180: запись, загруженная файлом в кабинет, играет прямо в архиве.
  it('запись с videoId — нативный video из кабинета с кадром и названием', () => {
    const { container } = renderCard({
      recordings: [{ title: 'Занятие целиком', videoId: 'v1' }],
    });

    const video = container.querySelector('video');
    expect(video).toHaveAttribute('src', '/api/lesson-videos/v1');
    expect(container.querySelector('img')).toHaveAttribute(
      'src',
      '/api/lesson-videos/v1/poster',
    );
    expect(video).toHaveAttribute('aria-label', 'Занятие целиком');
    expect(screen.getByText('Занятие целиком')).toBeInTheDocument();
    // Мёртвой ссылки «Открыть запись» без адреса быть не должно.
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByText(/Запись ушла/)).not.toBeInTheDocument();
  });

  it('запись с файлом и ссылкой — video раньше ссылки, ссылка остаётся', () => {
    const { container } = renderCard({
      recordings: [{ videoId: 'v1', url: 'https://cloud.example/rec' }],
    });

    const video = container.querySelector('video');
    const link = screen.getByRole('link', { name: 'Открыть запись' });
    expect(link).toHaveAttribute('href', 'https://cloud.example/rec');
    expect(video?.compareDocumentPosition(link)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(video).toHaveAttribute('aria-label', 'Запись занятия');
  });

  it('несколько записей — каждая своей строкой', () => {
    renderCard({
      recordings: [
        { title: 'Занятие целиком', url: 'https://cloud.example/rec-1' },
        { title: 'В канале', inTelegramOnly: true },
      ],
    });
    expect(screen.getByRole('link', { name: 'Открыть запись' })).toHaveAttribute(
      'href',
      'https://cloud.example/rec-1',
    );
    expect(screen.getByText(/Запись ушла/)).toHaveTextContent(
      'Запись ушла в канал школы — ищите её там под датой занятия.',
    );
  });
});

describe('ArchivedLessonCard — материалы занятия (ADR-0056)', () => {
  it('материалов нет — рубрики «Материалы» нет вовсе', () => {
    renderCard({ materials: [] });
    expect(screen.queryByText('Материалы')).not.toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('материал со ссылкой — название и «Открыть» ведёт по адресу в новой вкладке', () => {
    renderCard({ materials: [makeMaterial({ title: 'Форма 24, разбор' })] });
    expect(screen.getByText('Материалы')).toBeInTheDocument();
    expect(screen.getByText('Форма 24, разбор')).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Открыть' });
    expect(link).toHaveAttribute('href', 'https://example.com/book');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noreferrer');
  });

  it('несколько материалов — каждый своей строкой', () => {
    renderCard({
      materials: [
        makeMaterial({ id: 'm1', title: 'Форма 24, разбор' }),
        makeMaterial({
          id: 'm2',
          title: 'Ба-гуа-чжан, статья',
          url: 'https://example.com/2',
        }),
      ],
    });
    expect(screen.getByText('Форма 24, разбор')).toBeInTheDocument();
    expect(screen.getByText('Ба-гуа-чжан, статья')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Открыть' })).toHaveLength(2);
  });
});

describe('ArchivedLessonCard — отменено', () => {
  it('прошедшее отменённое занятие помечено «Занятие отменено»', () => {
    renderCard({ status: 'cancelled' });
    expect(screen.getByText('Занятие отменено')).toBeInTheDocument();
  });

  it('не отменённое — без пометки', () => {
    renderCard({ status: 'scheduled' });
    expect(screen.queryByText('Занятие отменено')).not.toBeInTheDocument();
  });
});
