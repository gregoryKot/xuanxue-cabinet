// Фокус и объявления блока «ссылка на запись» (ADR-0204). Кнопка, на которой
// стоял фокус, после действия исчезает из разметки: без этого фокус уходит в
// начало страницы, а скринридер не узнаёт, что доступ открылся или закрылся.
// После открытия фокус получает поле со ссылкой, после закрытия — снова
// «Открыть доступ по ссылке»; итог объявляет постоянная область role="status".
import { useEffect, useRef, useState, type RefObject } from 'react';

const OPENED_ANNOUNCEMENT = 'Доступ по ссылке открыт';
const CLOSED_ANNOUNCEMENT = 'Доступ по ссылке закрыт';

type FocusTarget = 'field' | 'open';

export interface ShareLinkFeedback {
  fieldRef: RefObject<HTMLInputElement | null>;
  openButtonRef: RefObject<HTMLButtonElement | null>;
  announcement: string;
  /** Обёртки над действиями хука: после успеха просят фокус и объявление. */
  handleOpen: () => Promise<void>;
  handleClose: () => Promise<void>;
}

export function useShareLinkFeedback(
  open: () => Promise<boolean>,
  close: () => Promise<boolean>,
  /** Диалог подтверждения открыт: фон под ним неактивен, фокус ему не отдать. */
  isDialogOpen: boolean,
): ShareLinkFeedback {
  const fieldRef = useRef<HTMLInputElement>(null);
  const openButtonRef = useRef<HTMLButtonElement>(null);
  const requestRef = useRef<FocusTarget | null>(null);
  const [announcement, setAnnouncement] = useState('');

  // Без списка зависимостей: фокус выдаётся в первый же коммит, где нужный
  // элемент уже есть и диалога уже нет, а не в тот, что мы угадали заранее.
  useEffect(() => {
    if (isDialogOpen || requestRef.current === null) return;
    const target = requestRef.current === 'field' ? fieldRef : openButtonRef;
    // Запрос выдаётся только после успешного действия, когда нужный элемент уже
    // в разметке; если его всё же нет, фокус пропускаем, а не ждём вечно.
    target.current?.focus();
    requestRef.current = null;
  });

  async function handleOpen(): Promise<void> {
    if (!(await open())) return;
    requestRef.current = 'field';
    setAnnouncement(OPENED_ANNOUNCEMENT);
  }

  async function handleClose(): Promise<void> {
    if (!(await close())) return;
    requestRef.current = 'open';
    setAnnouncement(CLOSED_ANNOUNCEMENT);
  }

  return { fieldRef, openButtonRef, announcement, handleOpen, handleClose };
}
