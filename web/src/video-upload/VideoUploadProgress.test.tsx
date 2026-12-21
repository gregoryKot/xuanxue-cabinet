// Вёрстка прогресса загрузки видео (ADR-0137, ADR-0165) — чистая функция
// состояния: здесь проверяется то, что видит и может нажать человек в каждой
// фазе. Сам хук мокать не нужно: состояние приходит пропсом.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { VideoUploadProgress } from './VideoUploadProgress';
import { IDLE_VIDEO_UPLOAD_STATE, type VideoUploadState } from './videoUploadState';

function stateIn(phase: VideoUploadState['phase'], sentParts = 1): VideoUploadState {
  return {
    ...IDLE_VIDEO_UPLOAD_STATE,
    phase,
    sentParts,
    partCount: 4,
    totalBytes: 32,
    partBytes: 8,
    confirmedBytes: sentParts * 8,
  };
}

function renderProgress(state: VideoUploadState) {
  const onCancel = vi.fn();
  const onResume = vi.fn();
  const onSkipCompression = vi.fn();
  render(
    <VideoUploadProgress
      state={state}
      onCancel={onCancel}
      onResume={onResume}
      onSkipCompression={onSkipCompression}
    />,
  );
  return { onCancel, onResume, onSkipCompression };
}

describe('VideoUploadProgress — idle/done', () => {
  it.each(['idle', 'done'] as const)('в фазе %s не рисует ничего', (phase) => {
    renderProgress(stateIn(phase));

    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('VideoUploadProgress — uploading', () => {
  it('полоса прогресса с семантикой progressbar и «N из M»', () => {
    renderProgress(stateIn('uploading'));

    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveAttribute('aria-valuenow', '25');
    expect(bar).toHaveAttribute('aria-valuemin', '0');
    expect(bar).toHaveAttribute('aria-valuemax', '100');
    expect(bar).toHaveAttribute('aria-valuetext', '25\u00A0%');
    expect(screen.getByText('25 %').tagName).toBe('STRONG');
    expect(screen.queryByText(/из/)).not.toBeInTheDocument();
  });

  it('с оценкой времени — «42 % · осталось около 6 минут», она же в valuetext', () => {
    renderProgress({
      ...stateIn('uploading', 0),
      confirmedBytes: 13,
      inFlightBytes: 0,
      totalBytes: 32,
      etaSeconds: 360,
    });

    expect(screen.getByRole('progressbar')).toHaveAttribute(
      'aria-valuetext',
      '40\u00A0% · осталось около 6 минут',
    );
    expect(screen.getByText('6 минут').tagName).toBe('STRONG');
  });

  it('все байты приняты, ответа complete ещё нет — «Собираем файл…» и 99 %', () => {
    renderProgress({ ...stateIn('uploading', 4), etaSeconds: 30 });

    expect(screen.getByText('Собираем файл…')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '99');
  });

  it('скринридеру объявляется только четверть: на 40 % — «Загружено 25 %»', () => {
    renderProgress({
      ...stateIn('uploading', 0),
      confirmedBytes: 13,
      totalBytes: 32,
      peakPercent: 40,
    });

    const live = document.querySelector('[aria-live="polite"]');
    expect(live).toHaveTextContent('Загружено 25 %');
  });

  it('«Отменить» зовёт onCancel, «Продолжить сейчас» без паузы не показан', async () => {
    const { onCancel } = renderProgress(stateIn('uploading'));
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Отменить' }));

    expect(onCancel).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Продолжить сейчас' })).toBeNull();
  });
});

describe('VideoUploadProgress — compressing', () => {
  it('«Сжимаем видео — 40%» с полосой на те же 40% и «Отменить»', async () => {
    const { onCancel } = renderProgress({
      ...stateIn('compressing', 0),
      compressProgress: 0.4,
    });
    const user = userEvent.setup();

    const bar = screen.getByRole('progressbar', { name: 'Сжатие видео' });
    expect(bar).toHaveAttribute('aria-valuenow', '40');
    expect(screen.getByText('40%').tagName).toBe('STRONG');
    expect(screen.getByText(/Сжимаем видео/)).toBeInTheDocument();
    expect(screen.queryByText(/из/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Отменить' }));
    expect(onCancel).toHaveBeenCalled();
  });

  it('на сжатии нет «Продолжить сейчас»: паузы у него нет', () => {
    renderProgress(stateIn('compressing', 0));

    expect(screen.queryByRole('button', { name: 'Продолжить сейчас' })).toBeNull();
  });
});

describe('VideoUploadProgress — «Отправить без сжатия»', () => {
  const SKIP_LABEL = 'Отправить без сжатия';

  it('на сжатии кнопка и пояснение есть, нажатие зовёт onSkipCompression', async () => {
    const { onSkipCompression, onCancel } = renderProgress({
      ...stateIn('compressing', 0),
      canSkipCompression: true,
    });
    const user = userEvent.setup();

    expect(screen.getByText('несколько раз меньше').tagName).toBe('STRONG');
    expect(screen.getByText(/на слабой связи оно уйдёт быстрее/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: SKIP_LABEL }));

    expect(onSkipCompression).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('исходник больше потолка вида видео — ни кнопки, ни пояснения', () => {
    renderProgress({ ...stateIn('compressing', 0), canSkipCompression: false });

    expect(screen.queryByRole('button', { name: SKIP_LABEL })).toBeNull();
    expect(screen.queryByText(/несколько раз меньше/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Отменить' })).toBeInTheDocument();
  });

  it.each(['uploading', 'waiting', 'cancelled', 'failed'] as const)(
    'в фазе %s кнопки нет, даже если признак остался в состоянии',
    (phase) => {
      renderProgress({ ...stateIn(phase), canSkipCompression: true });

      expect(screen.queryByRole('button', { name: SKIP_LABEL })).toBeNull();
      expect(screen.queryByText(/несколько раз меньше/)).toBeNull();
    },
  );
});

describe('VideoUploadProgress — просьба не закрывать страницу', () => {
  it.each(['compressing', 'uploading', 'waiting'] as const)(
    'в фазе %s строка есть, у всех видов видео одна',
    (phase) => {
      renderProgress(stateIn(phase));

      expect(screen.getByText(/Не закрывайте страницу/)).toBeInTheDocument();
      expect(screen.getByText('грузится').tagName).toBe('STRONG');
    },
  );

  it.each(['cancelled', 'failed'] as const)('в фазе %s строки уже нет', (phase) => {
    renderProgress(stateIn(phase));

    expect(screen.queryByText(/Не закрывайте страницу/)).not.toBeInTheDocument();
  });
});

describe('VideoUploadProgress — waiting', () => {
  it('«осталось» на паузе не показывается, даже если значения ещё в состоянии', () => {
    renderProgress({ ...stateIn('waiting', 1), inFlightBytes: 3, etaSeconds: 300 });

    expect(screen.queryByText(/осталось/)).not.toBeInTheDocument();
    expect(screen.getByText(/Связь пропала/)).toBeInTheDocument();
  });

  it('тихая строка про пропавшую связь и «Продолжить сейчас»', async () => {
    const { onResume } = renderProgress(stateIn('waiting', 2));
    const user = userEvent.setup();

    expect(screen.getByText(/Связь пропала/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Продолжить сейчас' }));

    expect(onResume).toHaveBeenCalled();
  });
});

describe('VideoUploadProgress — cancelled/failed', () => {
  it('cancelled — подсказка про повторный выбор того же файла, без полосы', () => {
    renderProgress(stateIn('cancelled'));

    expect(screen.getByText(/продолжится с места остановки/)).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('failed — только ошибка сервера: тот же файл отказ не исправит', () => {
    renderProgress({
      ...stateIn('failed'),
      error: { message: 'Файл, кажется, изменился' },
    });

    expect(screen.getByRole('alert')).toHaveTextContent('Файл, кажется, изменился');
    expect(screen.queryByText(/продолжится с места остановки/)).not.toBeInTheDocument();
  });
});

describe('VideoUploadProgress — объявления идут по пику', () => {
  it('текущий процент упал, пик 76 — объявление «75 %» не меняется', () => {
    renderProgress({
      ...stateIn('uploading', 0),
      confirmedBytes: 24,
      totalBytes: 32,
      peakPercent: 76,
    });

    expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent(
      'Загружено 75 %',
    );
  });
});
