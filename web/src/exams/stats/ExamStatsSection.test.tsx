import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type * as HttpModule from '../../api/http';
import {
  mockApiByPath,
  mockedApiFetch,
  resetApiFetchBetweenTests,
} from '../../test-support/apiFetchMock';
import { stubViewerTimeZone } from '../../test-support/viewerTimeZone';
import { makeAutoCheck, makeQuestion, makeStats } from './examStatsFixtures';
import { ExamStatsSection } from './ExamStatsSection';
import { NOTHING_STARTED_MESSAGE } from './examStatsText';

vi.mock('../../api/http', async () => {
  const actual = await vi.importActual<typeof HttpModule>('../../api/http');
  return { ...actual, apiFetch: vi.fn() };
});

resetApiFetchBetweenTests();
stubViewerTimeZone();

const SHOW = { name: 'Показать статистику' };

describe('ExamStatsSection', () => {
  it('свёрнут: запроса нет, кнопка не отправляет форму', () => {
    mockApiByPath({ '/exams/e1/stats': makeStats() });

    render(<ExamStatsSection examId="e1" />);

    expect(mockedApiFetch).not.toHaveBeenCalled();
    expect(screen.getByRole('button', SHOW)).toHaveAttribute('type', 'button');
  });

  it('по кнопке — скелетон, затем главное число, факты, вопросы и месяцы', async () => {
    const user = userEvent.setup();
    mockApiByPath({
      '/exams/e1/stats': makeStats({
        startedStudents: 8,
        submittedStudents: 6,
        passedStudents: 4,
        outcomes: { passed: 4, failed: 1, needs_work: 1 },
        attempts: { inProgress: 0, awaitingReview: 2, graded: 6, expired: 0 },
        medianSolveMinutes: 14,
        solveSampleSize: 6,
        questions: [
          makeQuestion('a', 0.2, {
            prompt: 'Сложный вопрос',
            trap: { text: 'пять', chosenCount: 3 },
          }),
          makeQuestion('b', 0.95, { prompt: 'Простой вопрос' }),
        ],
        months: [
          { month: '2026-10', submittedCount: 2 },
          { month: '2026-11', submittedCount: 4 },
        ],
      }),
    });

    const { container } = render(<ExamStatsSection examId="e1" />);
    await user.click(screen.getByRole('button', SHOW));

    expect(await screen.findByText(/Сдали/)).toHaveTextContent('Сдали 4 из 8 учеников');
    expect(mockedApiFetch).toHaveBeenCalledTimes(1);
    expect(container.querySelector('strong')).toHaveTextContent('4 из 8');
    expect(screen.getByText(/Ждут проверки/)).toHaveTextContent(
      'Ждут проверки: 2 работы',
    );
    expect(screen.getByText(/Обычно решают/)).toHaveTextContent('~14 минут');
    expect(screen.getByText('Сложный вопрос')).toBeInTheDocument();
    expect(screen.getByText(/Чаще всего ошибаются/)).toHaveTextContent('«пять»: 3 раза');
    expect(screen.getByText('ноябрь 2026 —', { exact: false })).toBeInTheDocument();
    expect(screen.queryByText(/NaN|undefined/)).not.toBeInTheDocument();
  });

  it('автопроверка: акцент, медиана, полоски по корзинам и пояснение', async () => {
    const user = userEvent.setup();
    mockApiByPath({
      '/exams/e1/stats': makeStats({
        startedStudents: 10,
        submittedStudents: 10,
        autoCheck: makeAutoCheck(),
      }),
    });

    render(<ExamStatsSection examId="e1" />);
    await user.click(screen.getByRole('button', SHOW));

    expect(await screen.findByText(/Без ошибок/)).toHaveTextContent(
      'Без ошибок — 4 из 10 работ',
    );
    expect(screen.getByText(/Обычно верно/)).toHaveTextContent('80%');
    expect(screen.getByText(/^75–99%/)).toHaveTextContent('75–99% — 3');
    expect(screen.getByText(/^меньше 25%/)).toBeInTheDocument();
    expect(screen.getByText(/без оценки учителя/)).toBeInTheDocument();
  });

  it('нет autoCheck — блока «Автопроверка» нет', async () => {
    const user = userEvent.setup();
    mockApiByPath({
      '/exams/e1/stats': makeStats({ startedStudents: 2, submittedStudents: 1 }),
    });

    render(<ExamStatsSection examId="e1" />);
    await user.click(screen.getByRole('button', SHOW));

    await screen.findByText(/Сдали работу/);
    expect(screen.queryByText('Автопроверка')).not.toBeInTheDocument();
  });

  it('вопросов больше десяти — первые десять и «Показать все 12»', async () => {
    const user = userEvent.setup();
    mockApiByPath({
      '/exams/e1/stats': makeStats({
        startedStudents: 3,
        submittedStudents: 3,
        questions: Array.from({ length: 12 }, (_, n) => makeQuestion(`q${n}`, 0.5)),
      }),
    });

    render(<ExamStatsSection examId="e1" />);
    await user.click(screen.getByRole('button', SHOW));

    expect(await screen.findByText('Все вопросы · 12')).toBeInTheDocument();
    expect(screen.getAllByText(/^Вопрос q/)).toHaveLength(10);
    const more = screen.getByRole('button', { name: 'Показать все 12' });
    expect(more).toHaveAttribute('type', 'button');

    await user.click(more);

    expect(screen.getAllByText(/^Вопрос q/)).toHaveLength(12);
    expect(
      screen.queryByRole('button', { name: /Показать все/ }),
    ).not.toBeInTheDocument();
  });

  it('до десяти вопросов — все сразу, кнопки нет; видны ловушка и пометка', async () => {
    const user = userEvent.setup();
    mockApiByPath({
      '/exams/e1/stats': makeStats({
        startedStudents: 3,
        submittedStudents: 3,
        questions: [
          makeQuestion('a', 0.2, { trap: { text: 'пять', chosenCount: 3 } }),
          makeQuestion('b', undefined, { askedCount: 2, videoAnswerCount: 1 }),
        ],
      }),
    });

    render(<ExamStatsSection examId="e1" />);
    await user.click(screen.getByRole('button', SHOW));

    expect(await screen.findByText('Все вопросы · 2')).toBeInTheDocument();
    expect(screen.getByText(/Чаще всего ошибаются/)).toHaveTextContent('«пять»');
    expect(screen.getByText(/мало ответов/)).toHaveTextContent('Ответов: 2');
    expect(screen.getByText(/^Видео-ответов:/)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Показать все/ }),
    ).not.toBeInTheDocument();
  });

  it('экзамен никто не начинал — одна честная строка', async () => {
    const user = userEvent.setup();
    mockApiByPath({ '/exams/e1/stats': makeStats() });

    render(<ExamStatsSection examId="e1" />);
    await user.click(screen.getByRole('button', SHOW));

    expect(await screen.findByText(NOTHING_STARTED_MESSAGE)).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('ошибка загрузки — текст и повтор', async () => {
    const user = userEvent.setup();
    const { ApiError } = await import('../../api/http');
    mockApiByPath({
      '/exams/e1/stats': new ApiError('Сервис недоступен', 503, 'unknown'),
    });

    render(<ExamStatsSection examId="e1" />);
    await user.click(screen.getByRole('button', SHOW));
    expect(await screen.findByRole('alert')).toHaveTextContent('Сервис недоступен');

    mockApiByPath({ '/exams/e1/stats': makeStats() });
    await user.click(screen.getByRole('button', { name: 'Попробовать ещё раз' }));

    expect(await screen.findByText(NOTHING_STARTED_MESSAGE)).toBeInTheDocument();
  });

  it('«Скрыть статистику» убирает блок', async () => {
    const user = userEvent.setup();
    mockApiByPath({ '/exams/e1/stats': makeStats() });

    render(<ExamStatsSection examId="e1" />);
    await user.click(screen.getByRole('button', SHOW));
    await screen.findByText(NOTHING_STARTED_MESSAGE);
    await user.click(screen.getByRole('button', { name: 'Скрыть статистику' }));

    expect(screen.queryByText(NOTHING_STARTED_MESSAGE)).not.toBeInTheDocument();
  });
});
