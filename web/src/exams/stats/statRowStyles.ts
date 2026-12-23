// Строки блоков статистики: одна поверхность на список, линия между строками
// (oneCardListStyle, ADR-0043/0088) — плашки не слипаются и не мозаика.
import type { CSSProperties } from 'react';

export const statRowStyle = (isLast: boolean): CSSProperties => ({
  padding: '12px 16px',
  fontSize: 16,
  borderBottom: isLast ? 'none' : '1px solid var(--line)',
});

export const statSubheadingStyle: CSSProperties = {
  margin: 0,
  fontSize: 14,
  fontWeight: 600,
  color: 'var(--ink-soft)',
};

export const statGroupStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
};

export const statMutedStyle: CSSProperties = {
  margin: '2px 0 0',
  fontSize: 14,
  color: 'var(--ink-soft)',
};
