// Свёрнутый блок «Название и ссылка для каналов» в секции записи (RecordingSection.tsx).
// Раскрытием управляет учитель; принудительно блок открывается при ошибке ссылки и когда
// ссылку или придержанный пост вернул сервер после перезагрузки вкладки, а обратно сам
// не закрывается: иначе поле ввода исчезало бы из-под руки, как только ссылка
// стала верной. Без ссылки в каналы уходит наш адрес без входа (ADR-0212).
import { useEffect, useState, type CSSProperties } from 'react';
import { LESSON_LIMITS } from '@xuanxue/shared';
import { Button } from '../components/Button';
import { Field, inputStyle } from '../components/Field';
import { RichText } from '../components/RichText';
import { TextLinkButton } from '../components/TextLinkButton';
import type { UseRecordingFormResult } from './useRecordingForm';

const DETAILS_SUMMARY = 'Название и ссылка для каналов — необязательно';
const CHANNELS_HINT =
  'Без ссылки в каналы группы уйдёт ссылка на эту запись в кабинете, она открывается ' +
  '**без входа**. Нет каналов — никуда не уйдёт.';
const POST_HELD_HINT =
  'В прошлый раз ссылка не разобралась, и в каналы ничего не уйдёт, пока вы не впишете ' +
  'её заново. Своей ссылки нет — нажмите **«Обойтись без своей ссылки»**.';
const DROP_LINK_LABEL = 'Обойтись без своей ссылки';
const ADD_BY_LINK_LABEL = 'Добавить только ссылку, без файла';
const ADD_BY_LINK_HINT =
  'Если файл есть, просто бросьте его выше: ссылка уйдёт вместе с ним.';

// `display: 'flex'` у `<summary>` убрал бы системный треугольник раскрытия (тот же приём,
// что в templates/PlaceholderChips.tsx): высоту цели нажатия даёт паддинг.
const summaryStyle: CSSProperties = {
  minHeight: 44,
  padding: '10px 0',
  cursor: 'pointer',
};
const bodyStyle: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 10 };
const hintStyle: CSSProperties = { margin: 0, fontSize: 14, color: 'var(--ink-soft)' };

export function RecordingFieldsBlock({ form }: { form: UseRecordingFormResult }) {
  const [isOpen, setOpen] = useState(false);
  const { urlError } = form;
  const { isPostHeld, isLinkRestored } = form.restored;
  useEffect(() => {
    if (urlError || isLinkRestored) setOpen(true);
  }, [urlError, isLinkRestored]);

  return (
    <details open={isOpen} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary style={summaryStyle}>{DETAILS_SUMMARY}</summary>
      <div style={bodyStyle}>
        <p style={hintStyle}>
          <RichText text={isPostHeld ? POST_HELD_HINT : CHANNELS_HINT} />
        </p>
        {isPostHeld && (
          <TextLinkButton onClick={() => form.setUrl('')}>
            {DROP_LINK_LABEL}
          </TextLinkButton>
        )}
        <Field label="Название записи" hint="Необязательно">
          <input
            style={inputStyle}
            maxLength={LESSON_LIMITS.recordingTitle}
            value={form.title}
            onChange={(e) => form.setTitle(e.target.value)}
          />
        </Field>
        <Field
          label="Ссылка на запись"
          hint="Для каналов: ученики откроют её по ссылке"
          error={urlError ?? form.byLink.error ?? undefined}
        >
          <input
            style={inputStyle}
            value={form.url}
            onChange={(e) => form.setUrl(e.target.value)}
            onBlur={form.checkUrl}
            placeholder="https://…"
          />
        </Field>
        {form.url.trim() !== '' && !form.isUploading && (
          <>
            <p style={hintStyle}>{ADD_BY_LINK_HINT}</p>
            <Button
              type="button"
              variant="secondary"
              pending={form.byLink.isPending}
              onClick={() => void form.byLink.add()}
            >
              {ADD_BY_LINK_LABEL}
            </Button>
          </>
        )}
      </div>
    </details>
  );
}
