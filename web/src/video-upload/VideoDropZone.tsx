// Зона «бросьте файл сюда» вокруг кнопки выбора файла (FilePickerButton.tsx): одно
// действие, два способа — перетащить с компьютера или нажать кнопку. На телефоне зоны
// как таковой нет, остаётся кнопка. Что делать с файлом дальше, знает экран: зона
// только отдаёт один годный файл. Объявление «загрузка началась» стоит на экране
// рядом (зона после выбора уступает место ходу загрузки, её live-область не пережила бы).
import type { CSSProperties, ReactNode } from 'react';
import { FilePickerButton } from '../components/FilePickerButton';
import { canDropFiles, useFileDrop } from './useFileDrop';

const ZONE_PADDING_PX = 20;
const zoneStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: 10,
  padding: ZONE_PADDING_PX,
  background: 'var(--card)',
  border: '1.5px dashed var(--control-border)',
  borderRadius: 'var(--radius-block)',
};
// Рамка толще на полпикселя с каждой стороны — паддинг на столько же меньше,
// чтобы страница под зоной не дёргалась.
const overStyle: CSSProperties = {
  ...zoneStyle,
  padding: ZONE_PADDING_PX - 0.5,
  background: 'var(--panel-warm)',
  border: '2px solid var(--terracotta)',
};
const titleStyle: CSSProperties = { margin: 0, fontSize: 16, fontWeight: 600 };
const refusalStyle: CSSProperties = { margin: 0, fontSize: 14, color: 'var(--danger)' };

interface VideoDropZoneProps {
  /** «Перетащите файл записи сюда»; показывается только там, где можно перетащить. */
  dropText: string;
  /** Подпись кнопки выбора. */
  label: string;
  acceptedTypes: readonly string[];
  onFile: (file: File) => void;
  /** Подсказка под кнопкой («До 2000 МБ»). */
  children?: ReactNode;
}

export function VideoDropZone({
  dropText,
  label,
  acceptedTypes,
  onFile,
  children,
}: VideoDropZoneProps) {
  const drop = useFileDrop({ acceptedTypes, onFile });
  const { clearRejection } = drop;
  const pickFile = (file: File) => {
    clearRejection();
    onFile(file);
  };

  return (
    <div style={drop.isOver ? overStyle : zoneStyle} {...drop.handlers}>
      {canDropFiles() && <p style={titleStyle}>{dropText}</p>}
      <FilePickerButton
        label={label}
        accept={acceptedTypes.join(',')}
        pending={false}
        variant="primary"
        onFile={pickFile}
      />
      {children}
      {drop.rejection && (
        <p role="alert" style={refusalStyle}>
          {drop.rejection}
        </p>
      )}
    </div>
  );
}
