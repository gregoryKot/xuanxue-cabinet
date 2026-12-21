// Страница записи занятия по ссылке без входа (`/r/:token`, ADR-0204). Маршрут
// публичный: ученики, которым YouTube недоступен, открывают ссылку из чата и
// смотрят, ничего не вводя. Токен в адресе — секрет: страница не кладёт его в
// заголовок вкладки, не пишет в аналитику (analyticsPrivacy.ts) и не шлёт по
// сети никому, кроме собственного API.
import type { CSSProperties } from 'react';
import { Link, useParams } from 'react-router-dom';
import { LoadErrorBanner } from '../components/LoadErrorBanner';
import { SchoolWordmark } from '../components/SchoolWordmark';
import {
  screenExplanationStyle,
  screenTitleStyle,
  textLinkHitAreaStyle,
  textLinkLineStyle,
} from '../components/screenLayout';
import { Skeleton, SkeletonLines } from '../components/Skeleton';
import { SkipLink, mainLandmarkProps } from '../components/SkipLink';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { PublicRecordingBody } from './PublicRecordingBody';
import { FALLBACK_PAGE_TITLE } from './publicRecordingText';
import { usePublicRecording } from './usePublicRecording';

const NOT_FOUND_TITLE = 'Запись по этой ссылке не открывается';
const CABINET_LINK_LABEL = 'Открыть кабинет школы';
// 16:9 — форма будущего плеера: страница не прыгает, когда он появится.
const PLAYER_ASPECT_RATIO = '16 / 9';
// Колонка шире входа (400): видео на мониторе читается при 720.
const COLUMN_MAX_WIDTH_PX = 720;

const pageStyle: CSSProperties = {
  display: 'flex',
  justifyContent: 'center',
  padding: '24px 16px 48px',
};
const columnStyle: CSSProperties = {
  width: '100%',
  maxWidth: COLUMN_MAX_WIDTH_PX,
  display: 'flex',
  flexDirection: 'column',
  gap: 18,
};
const cabinetLinkStyle: CSSProperties = {
  ...textLinkHitAreaStyle,
  alignSelf: 'flex-start',
};

export default function PublicRecordingScreen() {
  const { token = '' } = useParams();
  const { state, retry, recheck, countView } = usePublicRecording(token);
  useDocumentTitle(
    state.status === 'ready' ? state.recording.className : FALLBACK_PAGE_TITLE,
  );

  return (
    <>
      <SkipLink />
      <main style={pageStyle} {...mainLandmarkProps}>
        <div style={columnStyle}>
          <SchoolWordmark />
          {state.status === 'loading' && (
            <>
              {/* Заголовок есть и пока запись грузится: страница без h1 для
                  скринридера пуста. Зрячему хватает скелетона. */}
              <h1 className="xuanxue-sr-only">{FALLBACK_PAGE_TITLE}</h1>
              <SkeletonLines widths={['60%', '40%']} />
              <Skeleton
                h="auto"
                radius={14}
                style={{ aspectRatio: PLAYER_ASPECT_RATIO }}
              />
            </>
          )}
          {state.status === 'ready' && (
            <PublicRecordingBody
              token={token}
              recording={state.recording}
              onFirstPlay={countView}
              onPlayerFailure={recheck}
            />
          )}
          {state.status === 'notFound' && (
            <>
              <h1 style={screenTitleStyle}>{NOT_FOUND_TITLE}</h1>
              <p role="alert" style={screenExplanationStyle}>
                {state.message}
              </p>
            </>
          )}
          {state.status === 'error' && (
            <>
              <h1 style={screenTitleStyle}>{FALLBACK_PAGE_TITLE}</h1>
              <LoadErrorBanner message={state.message} onRetry={retry} />
            </>
          )}
          {/* Для тех, у кого кабинет есть: гостя «/» сама отправит на вход. */}
          <Link to="/" style={cabinetLinkStyle}>
            <span style={textLinkLineStyle}>{CABINET_LINK_LABEL}</span>
          </Link>
        </div>
      </main>
    </>
  );
}
