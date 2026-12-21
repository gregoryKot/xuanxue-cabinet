// Плашка загрузки записи над любым экраном (ADR-0205): сеть — фейковый транспорт,
// загрузки запускает сам стор, как это делает экран занятия.
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Profiler, type ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { LESSON_VIDEO_LIMITS } from '@xuanxue/shared';
import { ApiError } from '../api/http';
import { ShellNotices } from '../app/ShellNotices';
import {
  fakeSessionUpTo,
  makeFakeTransport,
  type FakeUploadResult,
} from '../test-support/fakeVideoTransport';
import { compressVideo } from './compressVideo';
import { UploadBanner } from './UploadBanner';
import { startVideoUpload } from './startVideoUpload';
import { getBannerVideoUploads } from './videoUploadBannerSource';
import {
  cancelVideoUpload,
  countVideoUploadEntries,
  discardVideoUpload,
  watchVideoUpload,
} from './videoUploadStore';

// Кадр-превью в jsdom снять нечем — иначе ждали бы потолок снимка (videoPosterPlan.ts).
vi.mock('./captureVideoPoster', () => ({
  captureVideoPoster: () => Promise.resolve(null),
}));

const NEVER = () => new Promise<never>(() => {});

type Transport = ReturnType<typeof makeFakeTransport>;

function start(
  key: string,
  transport: Transport,
  meta: { label?: string; returnTo?: string; maxBytes?: number } = {
    label: 'Тайцзи, вт 19:00',
    returnTo: `/planning/${key}`,
  },
) {
  const { maxBytes = LESSON_VIDEO_LIMITS.maxBytes, ...labels } = meta;
  startVideoUpload<FakeUploadResult>(key, {
    file: new File([new Uint8Array(20)], 'a.mp4'),
    createTransport: () => transport,
    onDone: () => {},
    maxBytes,
    tooLargeMessage: 'слишком большой',
    sleep: NEVER,
    canCompress: false,
    compress: compressVideo,
    isKeyed: true,
    ...labels,
  });
}

const running = () => makeFakeTransport({ start: NEVER });

function renderAt(path: string, ui: ReactNode = <UploadBanner />) {
  return render(<MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>);
}

describe('UploadBanner', () => {
  it('идёт загрузка записи: подпись, процент, полоса и ссылка на занятие', () => {
    start('l1', running());

    renderAt('/schedule');

    expect(screen.getByText('Тайцзи, вт 19:00')).toBeInTheDocument();
    expect(
      screen.getByText(
        (_, node) => node?.tagName === 'STRONG' && node.textContent === '0 %',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('link')).toHaveAttribute('href', '/planning/l1');
    expect(screen.getByRole('progressbar', { name: 'Загрузка записи' })).toHaveAttribute(
      'aria-valuenow',
      '0',
    );
  });

  it('на странице этого занятия плашки нет — там своя полоса', () => {
    start('l1', running());

    renderAt('/planning/l1');

    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('загрузка без подписи (видео вопроса, ответ ученика) плашку не показывает', () => {
    start('q1', running(), {});

    renderAt('/schedule');

    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('подпись без адреса возврата — плашки нет: вернуться некуда', () => {
    start('q1', running(), { label: 'Видео вопроса' });

    renderAt('/schedule');

    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('две загрузки — одна плашка «Загружаются 2 записи»', () => {
    start('l1', running());
    start('l2', running());

    renderAt('/schedule');

    expect(screen.getAllByRole('progressbar')).toHaveLength(1);
    expect(screen.getByText('2 записи')).toBeInTheDocument();
  });

  it('пауза: «Продолжить сейчас» снимает ожидание повтора', async () => {
    const transport = makeFakeTransport({
      start: () => Promise.reject(new ApiError('Нет связи.', 0, 'network')),
    });
    start('l1', transport);
    renderAt('/schedule');

    expect(
      await screen.findByText(/Связь пропала — продолжим сами, как только она вернётся/),
    ).toBeInTheDocument();
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Продолжить сейчас' }));

    await waitFor(() => expect(transport.start).toHaveBeenCalledTimes(2));
  });

  it('сбой: процент принятых байт и «Открыть занятие»; сброс убирает плашку', async () => {
    const transport = makeFakeTransport({
      uploadPart: (_id, part) =>
        part === 1
          ? Promise.resolve(fakeSessionUpTo(1))
          : Promise.reject(new ApiError('Файл не подходит.', 400, 'invalid_input')),
    });
    start('l1', transport);
    renderAt('/schedule');

    expect(await screen.findByText(/остановилась на/)).toHaveTextContent(/40\s%/);
    expect(screen.getByText('Открыть занятие')).toBeInTheDocument();

    act(() => discardVideoUpload('l1'));

    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('«Убрать» у сбоя сбрасывает запись: плашки нет, стор пуст', async () => {
    start(
      'l1',
      makeFakeTransport({
        uploadPart: () =>
          Promise.reject(new ApiError('Файл не подходит.', 400, 'invalid_input')),
      }),
    );
    renderAt('/schedule');
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Убрать' }));

    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(countVideoUploadEntries()).toBe(0);
  });

  it('отказ до отправки (файл больше потолка) плашки не оставляет', () => {
    start('l1', running(), {
      label: 'Тайцзи, вт 19:00',
      returnTo: '/planning/l1',
      maxBytes: 5,
    });

    renderAt('/schedule');

    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('«Убрать» у «готово» убирает плашку', async () => {
    start('l1', makeFakeTransport());
    renderAt('/schedule');
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Убрать' }));

    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(countVideoUploadEntries()).toBe(0);
  });

  it('чужая загрузка (без подписи) не меняет снимок плашки', () => {
    const before = getBannerVideoUploads();

    start('q1', running(), {});

    expect(getBannerVideoUploads()).toBe(before);
  });

  it('готово, а экран занятия итог не принял: плашка сообщает «загружена» и ведёт в занятие', async () => {
    start('l1', makeFakeTransport());
    renderAt('/schedule');

    expect(
      await screen.findByRole('link', {
        name: /^Запись «Тайцзи, вт 19:00» загружена\s*Открыть занятие$/,
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
  });

  it('экран занятия принял итог — плашка исчезает', async () => {
    start('l1', makeFakeTransport());
    renderAt('/schedule');
    await screen.findByRole('link', { name: /загружена/ });

    const onResult = vi.fn();
    let unwatch = () => {};
    act(() => {
      unwatch = watchVideoUpload('l1', onResult);
    });

    expect(onResult).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    unwatch();
  });

  it('отмена загрузки убирает плашку', async () => {
    start('l1', running());
    renderAt('/schedule');
    await screen.findByRole('progressbar');

    act(() => cancelVideoUpload('l1'));

    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('скринридеру объявляется «Запись загружена» одной вежливой областью', async () => {
    start('l1', makeFakeTransport());
    const { container } = renderAt('/schedule');

    await screen.findByRole('link', { name: /загружена/ });

    const live = container.querySelectorAll('[aria-live="polite"]');
    expect(live).toHaveLength(1);
    expect(live[0]).toHaveTextContent('Запись загружена');
  });
});

let parentRenders = 0;

/** Стоит на месте AppShell: считает собственные рендеры. */
function Probe() {
  parentRenders += 1;
  return <ShellNotices />;
}

describe('ShellNotices', () => {
  it('события загрузки перерисовывают плашку, а не родителя оболочки', async () => {
    const renders = vi.fn();
    renderAt(
      '/schedule',
      <Profiler id="shell" onRender={renders}>
        <Probe />
      </Profiler>,
    );
    const before = renders.mock.calls.length;

    act(() => start('l1', running()));
    await screen.findByRole('progressbar');

    // Профайлер видит и плашку внутри; родитель же сам не вызывал рендер.
    expect(parentRenders).toBe(1);
    expect(renders.mock.calls.length).toBeGreaterThan(before);
  });
});
