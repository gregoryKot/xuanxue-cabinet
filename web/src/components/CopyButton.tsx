// Кнопка «Скопировать» поверх useCopyText (broadcasts/useCopyText.ts) — одна
// механика на все места, где что-то копируют (CLAUDE.md «Одна механика — один
// компонент»): после клика подпись кнопки меняется на «Скопировано», а скринридеру
// то же объявляет постоянно стоящая живая область (подпись кнопки он при смене
// не читает). Ошибку копирования рисует вызывающий — у каждого места своя
// раскладка, а текст общий: `copy.error`.
import type { UseCopyTextResult } from '../broadcasts/useCopyText';
import { Button } from './Button';
import { TextLinkButton } from './TextLinkButton';

const COPY_LABEL = 'Скопировать';
const COPIED_LABEL = 'Скопировано';
const COPIED_ANNOUNCEMENT = 'Скопировано в буфер обмена';

interface CopyButtonProps {
  copied: UseCopyTextResult['copied'];
  /** Что делает клик: чаще всего `() => copy.copy(text)`; у ручной доставки
   * текст сначала приходит с сервера. */
  onCopy: () => void | Promise<void>;
  /** `link` — тихая строка внутри карточки; остальные — кнопка (Button.tsx). */
  variant?: 'primary' | 'secondary' | 'link';
}

export function CopyButton({ copied, onCopy, variant = 'secondary' }: CopyButtonProps) {
  const label = copied ? COPIED_LABEL : COPY_LABEL;
  return (
    <>
      {variant === 'link' ? (
        <TextLinkButton onClick={() => void onCopy()}>{label}</TextLinkButton>
      ) : (
        <Button type="button" variant={variant} onClick={() => void onCopy()}>
          {label}
        </Button>
      )}
      <span role="status" className="xuanxue-sr-only">
        {copied ? COPIED_ANNOUNCEMENT : ''}
      </span>
    </>
  );
}
