// Плашка «запись загружается» над содержимым любого экрана кабинета (ADR-0205): учитель
// запустил загрузку записи занятия и ушёл — видит ход и одним нажатием возвращается.
// Подписана на стор сама, поэтому оболочка на каждое событие загрузки не
// перерисовывается. Одна область aria-live стоит всегда (даже без плашки): текст в
// только что появившейся области скринридер не объявляет.
import type { CSSProperties } from 'react';
import { useSyncExternalStore } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { RichText } from '../components/RichText';
import { Button } from '../components/Button';
import { shellBannerStyle } from '../components/shellBannerStyle';
import { describeUploadBanner } from './uploadBannerText';
import { getBannerVideoUploads } from './videoUploadBannerSource';
import { resumeVideoUpload, subscribeVideoUploads } from './videoUploadStore';

const BANNER_HEIGHT_PX = 44;
const BAR_HEIGHT_PX = 3;

const bannerStyle: CSSProperties = {
  ...shellBannerStyle,
  position: 'relative',
  flexWrap: 'nowrap',
  minHeight: BANNER_HEIGHT_PX,
  padding: `0 16px ${BAR_HEIGHT_PX}px`,
};
const linkStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  flex: 1,
  minWidth: 0,
  minHeight: BANNER_HEIGHT_PX,
  color: 'inherit',
  textDecoration: 'none',
  fontSize: 14,
  whiteSpace: 'nowrap',
};
// Усекается подпись занятия, а начало и процент остаются на виду (360 px).
const shrinkStyle: CSSProperties = { overflow: 'hidden', textOverflow: 'ellipsis' };
const fixedStyle: CSSProperties = { flexShrink: 0 };
const openStyle: CSSProperties = {
  ...fixedStyle,
  marginLeft: 12,
  color: 'var(--terracotta-text)',
  textDecoration: 'underline',
};
const trackStyle: CSSProperties = {
  position: 'absolute',
  left: 0,
  right: 0,
  bottom: 0,
  height: BAR_HEIGHT_PX,
  background: 'var(--line)',
};

function ResumeButton({ uploadKey, label }: { uploadKey: string; label: string }) {
  return (
    <Button variant="secondary" onClick={() => resumeVideoUpload(uploadKey)}>
      {label}
    </Button>
  );
}

export function UploadBanner() {
  const items = useSyncExternalStore(subscribeVideoUploads, getBannerVideoUploads);
  const { pathname } = useLocation();
  const view = describeUploadBanner(items, pathname);

  return (
    <>
      <p className="xuanxue-sr-only" aria-live="polite">
        {view?.announcement}
      </p>
      {view && (
        <div style={bannerStyle}>
          <Link to={view.to} style={linkStyle}>
            <span style={view.label === null ? shrinkStyle : fixedStyle}>
              <RichText text={view.lead} />
            </span>
            {view.label !== null && (
              <>
                <span style={shrinkStyle}>{view.label}</span>
                <span style={fixedStyle}>
                  <RichText text={view.tail} />
                </span>
              </>
            )}
            {view.openLabel && <span style={openStyle}>{view.openLabel}</span>}
          </Link>
          {view.resumeKey !== null && (
            <ResumeButton uploadKey={view.resumeKey} label={view.resumeLabel} />
          )}
          <div
            role="progressbar"
            aria-label={view.barLabel}
            aria-valuenow={view.percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuetext={view.valueText}
            style={trackStyle}
          >
            <div
              style={{
                height: '100%',
                width: `${view.percent}%`,
                background: 'var(--terracotta)',
                // Глушится глобальным правилом prefers-reduced-motion (index.css).
                transition: 'width 0.4s linear',
              }}
            />
          </div>
        </div>
      )}
    </>
  );
}
