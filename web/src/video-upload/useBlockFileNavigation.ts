// Пока экран принимает файлы, браузер не должен открывать брошенный мимо зоны файл вместо
// кабинета: загрузка на два гигабайта оборвалась бы вместе со вкладкой. Зона записи исчезает
// во время загрузки и под карточкой «продолжим», а рука всё равно тянется бросить файл.
import { useEffect } from 'react';
import { isFileDrag } from './useFileDrop';

export function useBlockFileNavigation(): void {
  useEffect(() => {
    const block = (event: DragEvent) => {
      if (isFileDrag(event)) event.preventDefault();
    };
    window.addEventListener('dragover', block);
    window.addEventListener('drop', block);
    return () => {
      window.removeEventListener('dragover', block);
      window.removeEventListener('drop', block);
    };
  }, []);
}
