// Крестик «закрыть» — рисунком, а не символом «×»: у символа высота и центр
// зависят от шрифта. Имя кнопке даёт её `aria-label`, сам знак скринридер
// пропускает.
const ICON_SIZE_PX = 16;

export function CloseIcon() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={ICON_SIZE_PX}
      height={ICON_SIZE_PX}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    >
      <path d="M3 3l10 10M13 3L3 13" />
    </svg>
  );
}
