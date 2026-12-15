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
import { makeQuestion, makeStats } from './examStatsFixtures';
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

  it('все ответили верно — блока «трудных» нет, только «лёгкие»', async () => {
    const user = userEvent.setup();
    mockApiByPath({
      '/exams/e1/stats': makeStats({
        startedStudents: 3,
        submittedStudents: 3,
        questions: [makeQuestion('a', 1), makeQuestion('b', 1)],
      }),
    });

    render(<ExamStatsSection examId="e1" />);
    await user.click(screen.getByRole('button', SHOW));

    expect(await screen.findByText('Самые лёгкие вопросы')).toBeInTheDocument();
    expect(screen.queryByText('Самые трудные вопросы')).not.toBeInTheDocument();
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
