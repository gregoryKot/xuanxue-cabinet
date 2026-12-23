// Карточка «поставьте кабинет на телефон» в оболочке (docs/PWA.md) — под
// NewVersionBanner.tsx, на той же тёплой плашке, но в одну строку высотой около
// 60px: прежняя карточка с абзацем и двумя кнопками занимала на телефоне треть
// каждого экрана. Зачем ставить подробно объясняет «/install», здесь — два
// слова. Решение «показывать ли» целиком здесь, AppShell.tsx его не знает
// (CLAUDE.md «Логика вне компонентов»). Не рисуется: на компьютере, если
// кабинет уже стоит (shouldOfferInstall), на самом экране «/install» и после
// крестика «Не сейчас» (localStorage, только удобство устройства, не настройка
// профиля — installCardDismissal.ts).
//
// Нажатие на строку открывает окно с роликом под браузер посетителя
// (InstallVideoDialog.tsx) — владелец, 2026-11-25: «сделай всплывающее
// аккуратное окно для тех, кто с телефона»; где браузер умеет ставить сам
// (canPrompt), строка зовёт его запрос. Само окно не выскакивает (CLAUDE.md
// «Ноль нагрузки на ученика»).
import type { CSSProperties } from 'react';
import { useState } from 'react';
import { INSTALL_SCREEN_PATH } from './installPath';
import { useLocation } from 'react-router-dom';
import { CloseIcon } from '../components/CloseIcon';
import { textLinkLineStyle } from '../components/screenLayout';
import { shellBannerStyle } from '../components/shellBannerStyle';
import { detectInstallBrowser, shouldOfferInstall } from '../pwa/installEnvironment';
import { useInstallPrompt } from '../pwa/useInstallPrompt';
import { dismissInstallCard, isInstallCardDismissed } from './installCardDismissal';
import { InstallVideoDialog } from './InstallVideoDialog';

const CARD_TITLE = 'Поставьте кабинет на телефон';
const CARD_REASON = 'Придут уведомления';
const INSTALL_LABEL = 'Установить';
const HOW_TO_LABEL = 'Как поставить';
const DISMISS_LABEL = 'Не сейчас';

// Цель нажатия пальцем (CLAUDE.md «Доступность»).
const TOUCH_TARGET_PX = 44;

// Плашка «кабинет обновился» переносит кнопку под текст, эта — никогда: крестик
// всегда справа. Поля по краям не меньше 8px, чтобы рамка фокуса не обрезалась.
const cardStyle: CSSProperties = {
  ...shellBannerStyle,
  flexWrap: 'nowrap',
  gap: 8,
  padding: '8px 8px 8px 16px',
};
const actionStyle: CSSProperties = {
  flex: 1,
  minWidth: 0,
  minHeight: TOUCH_TARGET_PX,
  padding: 0,
  border: 0,
  background: 'none',
  font: 'inherit',
  lineHeight: 1.35,
  textAlign: 'left',
  cursor: 'pointer',
};
const titleStyle: CSSProperties = { display: 'block', fontWeight: 500 };
const hintStyle: CSSProperties = { display: 'block', fontSize: 13 };
const closeStyle: CSSProperties = {
  display: 'flex',
  flexShrink: 0,
  alignItems: 'center',
  justifyContent: 'center',
  width: TOUCH_TARGET_PX,
  height: TOUCH_TARGET_PX,
  padding: 0,
  border: 0,
  background: 'none',
  cursor: 'pointer',
};

export function InstallAppCard() {
  const { pathname } = useLocation();
  const { canPrompt, promptInstall } = useInstallPrompt();
  const [dismissed, setDismissed] = useState(isInstallCardDismissed);
  const [videoOpen, setVideoOpen] = useState(false);

  if (dismissed) return null;
  if (pathname === INSTALL_SCREEN_PATH) return null;
  if (!shouldOfferInstall()) return null;
  // Карточка рисуется только на телефоне, а у телефона браузер для ролика
  // есть всегда; проверка ниже — для типа, не для поведения.
  const videoBrowser = detectInstallBrowser();

  function handleDismiss() {
    dismissInstallCard();
    setDismissed(true);
  }

  function handleAction() {
    if (canPrompt) void promptInstall();
    else setVideoOpen(true);
  }

  return (
    <aside aria-label={CARD_TITLE} style={cardStyle}>
      <button type="button" style={actionStyle} onClick={handleAction}>
        <span style={titleStyle}>{CARD_TITLE}</span>
        <span style={hintStyle}>
          {CARD_REASON} ·{' '}
          <span style={textLinkLineStyle}>
            {canPrompt ? INSTALL_LABEL : HOW_TO_LABEL}
          </span>
        </span>
      </button>
      <button
        type="button"
        aria-label={DISMISS_LABEL}
        style={closeStyle}
        onClick={handleDismiss}
      >
        <CloseIcon />
      </button>
      {videoOpen && videoBrowser && (
        <InstallVideoDialog browser={videoBrowser} onClose={() => setVideoOpen(false)} />
      )}
    </aside>
  );
}
