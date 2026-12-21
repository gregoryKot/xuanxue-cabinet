// Зона «бросьте файл сюда»: подсветка по счётчику вложенности, один годный файл, понятный
// отказ текстом, телефон без слов «перетащите».
import { createEvent, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VideoDropZone } from './VideoDropZone';
import {
  DROP_MANY_FILES_MESSAGE,
  DROP_NOT_VIDEO_MESSAGE,
  isFileDrag,
  rejectDroppedFiles,
} from './useFileDrop';

const TYPES = ['video/mp4', 'video/webm'];
const video = (name = 'a.mp4', type = 'video/mp4') => new File(['x'], name, { type });

function renderZone(onFile = vi.fn()) {
  render(
    <VideoDropZone
      dropText="Перетащите файл записи сюда"
      label="Выбрать файл записи"
      acceptedTypes={TYPES}
      onFile={onFile}
    >
      <p>До 2000 МБ</p>
    </VideoDropZone>,
  );
  return { onFile, zone: screen.getByText('До 2000 МБ').parentElement as HTMLElement };
}

const fileDrag = (files: File[] = []) => ({ dataTransfer: { types: ['Files'], files } });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('isFileDrag и rejectDroppedFiles', () => {
  it('файл — да; текст со страницы и событие без dataTransfer — нет', () => {
    expect(isFileDrag({ dataTransfer: { types: ['Files'] } } as never)).toBe(true);
    expect(isFileDrag({ dataTransfer: { types: ['text/plain'] } } as never)).toBe(false);
    expect(isFileDrag({ dataTransfer: null } as never)).toBe(false);
  });

  it('один видеофайл и файл без типа годятся; два файла, ноль и не-видео — отказ', () => {
    expect(rejectDroppedFiles([video()], TYPES)).toBeNull();
    expect(rejectDroppedFiles([video('a.mov', '')], TYPES)).toBeNull();
    expect(rejectDroppedFiles([video(), video()], TYPES)).toBe(DROP_MANY_FILES_MESSAGE);
    expect(rejectDroppedFiles([], TYPES)).toBe(DROP_MANY_FILES_MESSAGE);
    expect(rejectDroppedFiles([video('a.pdf', 'application/pdf')], TYPES)).toBe(
      DROP_NOT_VIDEO_MESSAGE,
    );
  });
});

describe('VideoDropZone', () => {
  it('на компьютере: слова «Перетащите…», кнопка и подсказка', () => {
    renderZone();

    expect(screen.getByText('Перетащите файл записи сюда')).toBeInTheDocument();
    expect(screen.getByLabelText('Выбрать файл записи')).toBeInTheDocument();
    expect(screen.getByText('До 2000 МБ')).toBeInTheDocument();
  });

  it('на телефоне (pointer: coarse) — только кнопка, слова «перетащите» нет', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(pointer: coarse)',
    }));
    renderZone();

    expect(screen.queryByText(/Перетащите/)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Выбрать файл записи')).toBeInTheDocument();
  });

  it('рамка зоны не мигает на вложенных элементах и гаснет, когда файл ушёл', () => {
    const { zone } = renderZone();
    const child = screen.getByText('До 2000 МБ');
    expect(zone.style.border).toContain('dashed');

    fireEvent.dragEnter(zone, fileDrag());
    fireEvent.dragEnter(child, fileDrag());
    expect(zone.style.border).toContain('2px solid');
    fireEvent.dragLeave(zone, fileDrag());
    expect(zone.style.border).toContain('2px solid');
    fireEvent.dragLeave(child, fileDrag());
    expect(zone.style.border).toContain('dashed');
    fireEvent.dragLeave(zone, fileDrag());
    expect(zone.style.border).toContain('dashed');
  });

  it('тянут не файл (выделенный текст) — зона не реагирует и drop не перехватывает', () => {
    const { zone, onFile } = renderZone();
    const text = { dataTransfer: { types: ['text/plain'], files: [] } };

    fireEvent.dragEnter(zone, text);
    fireEvent.dragOver(zone, text);
    fireEvent.dragLeave(zone, text);
    const drop = createEvent.drop(zone, text);
    fireEvent(zone, drop);

    expect(zone.style.border).toContain('dashed');
    expect(drop.defaultPrevented).toBe(false);
    expect(onFile).not.toHaveBeenCalled();
  });

  it('dragover принимает файл, drop отдаёт один видеофайл и подавляет открытие файла браузером', () => {
    const { zone, onFile } = renderZone();
    const file = video();

    const over = createEvent.dragOver(zone, fileDrag([file]));
    fireEvent(zone, over);
    const drop = createEvent.drop(zone, fileDrag([file]));
    fireEvent(zone, drop);

    expect(over.defaultPrevented).toBe(true);
    expect(drop.defaultPrevented).toBe(true);
    expect(onFile).toHaveBeenCalledWith(file);
    expect(zone.style.border).toContain('dashed');
  });

  it.each([
    ['два файла', [video(), video('b.mp4')], DROP_MANY_FILES_MESSAGE],
    ['не видео', [video('a.pdf', 'application/pdf')], DROP_NOT_VIDEO_MESSAGE],
  ])('%s — отказ текстом, загрузка не стартует', (_name, files, message) => {
    const { zone, onFile } = renderZone();

    fireEvent.drop(zone, fileDrag(files));

    expect(screen.getByRole('alert')).toHaveTextContent(message);
    expect(onFile).not.toHaveBeenCalled();
  });

  it('выбор кнопкой после отказа убирает отказ и отдаёт файл', async () => {
    const { zone, onFile } = renderZone();
    fireEvent.drop(zone, fileDrag([video(), video('b.mp4')]));

    await userEvent.upload(screen.getByLabelText('Выбрать файл записи'), video());

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(onFile).toHaveBeenCalledTimes(1);
  });
});
