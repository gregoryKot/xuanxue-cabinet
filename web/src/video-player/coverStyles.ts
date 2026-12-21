import type { CSSProperties } from 'react';

// Под кадром видео занимает ту же коробку 16:9 (у ещё не загруженного
// `<video>` своей высоты нет), а сцена закрывает его целиком.
export const coveredWrapStyle: CSSProperties = {
  aspectRatio: '16 / 9',
  overflow: 'hidden',
  borderRadius: 'var(--radius-block)',
};
export const coveredVideoStyle: CSSProperties = {
  position: 'absolute',
  inset: 0,
  height: '100%',
};
