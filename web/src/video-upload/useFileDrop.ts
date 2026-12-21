// Перетаскивание файла на зону (VideoDropZone.tsx): подсветка «файл над зоной» и
// разбор брошенного. dragenter и dragleave прилетают и от вложенных элементов зоны,
// поэтому «над зоной» считается счётчиком вложенности, а не одним флагом: иначе рамка
// мигала бы на каждом переходе между кнопкой и подписью. Чистая логика без разметки.
import { useCallback, useState, type DragEvent } from 'react';

export const DROP_MANY_FILES_MESSAGE = 'Бросьте один файл — запись загружается по одной.';
export const DROP_NOT_VIDEO_MESSAGE =
  'Это не видео. Бросьте файл записи в MP4, MOV или WebM.';

/** Тянут именно файл, а не выделенный текст или картинку со страницы. */
export function isFileDrag(event: { dataTransfer: DataTransfer | null }): boolean {
  return Array.from(event.dataTransfer?.types ?? []).includes('Files');
}

/** Перетаскивание есть там, где есть мышь: на телефоне (pointer: coarse) файл
 * выбирают кнопкой, а слово «перетащите» сбивало бы с толку. */
export function canDropFiles(): boolean {
  return !window.matchMedia('(pointer: coarse)').matches;
}

/** Текст отказа для брошенных файлов; `null` — файл годится. Пустой тип не режем:
 * часть систем не называет тип у .mov, а сервер всё равно сверяет сигнатуру. */
export function rejectDroppedFiles(
  files: readonly File[],
  acceptedTypes: readonly string[],
): string | null {
  const [file, ...rest] = files;
  if (!file || rest.length > 0) return DROP_MANY_FILES_MESSAGE;
  return file.type !== '' && !acceptedTypes.includes(file.type)
    ? DROP_NOT_VIDEO_MESSAGE
    : null;
}

interface UseFileDropOptions {
  acceptedTypes: readonly string[];
  onFile: (file: File) => void;
}

export function useFileDrop({ acceptedTypes, onFile }: UseFileDropOptions) {
  const [depth, setDepth] = useState(0);
  const [rejection, setRejection] = useState<string | null>(null);

  const onDragEnter = useCallback((event: DragEvent) => {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    setDepth((value) => value + 1);
  }, []);
  const onDragOver = useCallback((event: DragEvent) => {
    // Без preventDefault на dragover браузер не отдаст файл в drop.
    if (isFileDrag(event)) event.preventDefault();
  }, []);
  const onDragLeave = useCallback((event: DragEvent) => {
    if (!isFileDrag(event)) return;
    setDepth((value) => Math.max(0, value - 1));
  }, []);
  const onDrop = useCallback(
    (event: DragEvent) => {
      if (!isFileDrag(event)) return;
      // Иначе браузер откроет брошенный файл вместо кабинета.
      event.preventDefault();
      setDepth(0);
      const files = Array.from(event.dataTransfer.files);
      const refusal = rejectDroppedFiles(files, acceptedTypes);
      setRejection(refusal);
      const [file] = files;
      if (refusal === null && file) onFile(file);
    },
    [acceptedTypes, onFile],
  );

  return {
    isOver: depth > 0,
    rejection,
    clearRejection: () => setRejection(null),
    handlers: { onDragEnter, onDragOver, onDragLeave, onDrop },
  };
}
