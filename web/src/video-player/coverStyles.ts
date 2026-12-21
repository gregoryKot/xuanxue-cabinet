import type { CSSProperties } from 'react';

// Под кадром видео занимает ту же коробку 16:9 (у ещё не загруженного
// `<video>` своей высоты нет), а сцена закрывает его целиком.
export const coveredWrapStyle: CSSProperties = {
  aspectRatio: '16 / 9',
  overflow: 'hidden',
  borderRadius: 'var(--radius-block)',
};
const coveredVideoStyle: CSSProperties = {
  position: 'absolute',
  inset: 0,
  height: '100%',
};

const baseStyle: CSSProperties = {
  display: 'block',
  width: '100%',
  maxWidth: '100%',
  height: 'auto',
  borderRadius: 'var(--radius-card)',
  background: '#000',
};

// Обёртка нужна плашке (`position: absolute` ждёт родителя с `relative`).
// Ширина 100% — как была у самого `<video>`: в колонке с `align-items:
// flex-start` (exam-items/useVideoAttach.tsx) блок без неё сжался бы до
// размера содержимого. У плитки ещё и высота: коробку задаёт класс в
// index.css, обёртка обязана её заполнить, иначе `height: 100%` у видео
// не от чего считать.
export const wrapStyle: CSSProperties = { position: 'relative', width: '100%' };

// Зеркало (PlayerTray.tsx) отражает только само видео: кнопки и шкала лежат
// отдельными слоями и остаются читаемыми.
const mirroredVideoStyle: CSSProperties = { transform: 'scaleX(-1)' };

interface VideoStyleOptions {
  maxHeight: string | number;
  isTile: boolean;
  isCovered: boolean;
  isMirrored: boolean;
}

export function videoStyle({
  maxHeight,
  isTile,
  isCovered,
  isMirrored,
}: VideoStyleOptions): CSSProperties {
  return {
    ...baseStyle,
    maxHeight,
    objectFit: isTile ? 'contain' : undefined,
    height: isTile ? '100%' : 'auto',
    ...(isCovered ? coveredVideoStyle : null),
    ...(isMirrored ? mirroredVideoStyle : null),
  };
}
