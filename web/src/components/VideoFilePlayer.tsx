// Нативный `<video>` файла из R2 (ADR-0133, ADR-0137) вместе с плашкой отказа
// (VideoFailureOverlay.tsx). Вынесен из ExamVideoPlayer.tsx, чтобы выбор
// источника (файл или ссылка) и починка оборванной загрузки не жили в одном
// файле.
//
// Обрыв связи и сворачивание приложения чинит useVideoRecovery.ts: он
// перезагружает элемент сам и возвращает секунду. Плашка нужна, когда три
// попытки подряд не помогли или браузер не открывает формат: без неё человеку
// осталась бы перезагрузка страницы.
import { useRef, type CSSProperties } from 'react';
import type { PlaybackSender } from '../api/playbackReport';
import { ChromeSlot } from '../video-player/ChromeSlot';
import { PlayerPoster } from '../video-player/PlayerPoster';
import { coveredVideoStyle, coveredWrapStyle } from '../video-player/coverStyles';
import { useChromeReady } from '../video-player/useChromeReady';
import { useCoverStart } from '../video-player/useCoverStart';
import { VideoFailureOverlay } from './VideoFailureOverlay';
import { VIDEO_MAX_HEIGHT, type VideoFileSize } from './videoFileSize';
import { useFailureNotice } from './useFailureNotice';
import { usePlaybackReport } from './usePlaybackReport';
import { useVideoRecovery } from './useVideoRecovery';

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
const wrapStyle: CSSProperties = { position: 'relative', width: '100%' };

interface VideoFilePlayerProps {
  src: string;
  /** Доступное имя видео — формулировка вопроса или подпись варианта. */
  title?: string;
  size: VideoFileSize;
  /** Один раз за жизнь плеера, на первое `playing`: страница записи без входа
   * считает так запуски просмотра для учителя (ADR-0204). Перемотка и пауза
   * счёт не увеличивают. */
  onFirstPlay?: () => void;
  /** Плеер перешёл в состояние отказа (плашка «связь оборвалась» или «формат
   * не открывается»). Страница записи без входа по нему проверяет, не закрыли
   * ли ссылку: 404 файла от обрыва связи плеер отличить не может. */
  onFailure?: () => void;
  /** Адрес кадра-превью. Не задан — `<src>/poster`; `null` — кадра нет, атрибут
   * не ставится и лишнего запроса с 404 не будет. */
  poster?: string | null;
  /** Счётчики воспроизведения записи (ADR-0206): запись пошла или не открылась.
   * Не задан — плеер ничего не отправляет (видео вопросов и ответов экзамена). */
  reportPlayback?: PlaybackSender;
  /** Кадр с кнопкой «Смотреть» вместо нативного вида до запуска (ADR-0208):
   * записи занятий. Видео вопросов и ответов экзамена и миниатюры — нативные. */
  hasCover?: boolean;
  /** Длительность записи в секундах для подписи на кадре; сервер её пока не
   * отдаёт — подписи нет. */
  durationSeconds?: number;
}

export function VideoFilePlayer({
  src,
  title,
  size,
  onFirstPlay,
  onFailure,
  poster,
  reportPlayback,
  hasCover = false,
  durationSeconds,
}: VideoFilePlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const hasPlayedRef = useRef(false);
  const posterUrl = poster === undefined ? `${src}/poster` : poster;
  const cover = useCoverStart({ videoRef, isEnabled: hasCover, posterUrl });
  const { isChromeReady, onChromeReady } = useChromeReady(hasCover);
  const { failure, retry } = useVideoRecovery(videoRef, src);
  const playback = usePlaybackReport(reportPlayback, failure);
  useFailureNotice(failure, onFailure);

  function handlePlaying(): void {
    cover.onPlaying();
    playback.playing();
    if (hasPlayedRef.current) return;
    hasPlayedRef.current = true;
    onFirstPlay?.();
  }

  return (
    <div
      ref={wrapRef}
      className={hasCover ? 'xuanxue-player-wrap' : undefined}
      style={{
        ...wrapStyle,
        height: size === 'tile' ? '100%' : undefined,
        ...(cover.isCovered ? coveredWrapStyle : null),
      }}
    >
      {/* Кадр-превью отдаёт сервер с теми же правами, что и видео (ADR-0165). У
          старого видео кадра нет: 404, чёрный прямоугольник, как раньше. */}
      {/* Субтитров нет: у видео вопроса это короткий клип движения без речи
          (ADR-0133, «Контекст» — «референс учителя»), у видео-ответа —
          снятая учеником форма, тоже без слов (ADR-0137), не запись занятия. */}
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <video
        ref={videoRef}
        controls={!cover.isCovered && !isChromeReady}
        preload={cover.preload}
        playsInline
        poster={hasCover ? undefined : (posterUrl ?? undefined)}
        src={src}
        aria-label={title}
        tabIndex={hasCover ? -1 : undefined}
        onPlay={playback.play}
        onPause={playback.pause}
        onPlaying={handlePlaying}
        style={{
          ...baseStyle,
          maxHeight: VIDEO_MAX_HEIGHT[size],
          objectFit: size === 'tile' ? 'contain' : undefined,
          height: size === 'tile' ? '100%' : 'auto',
          ...(cover.isCovered ? coveredVideoStyle : null),
        }}
      />
      {cover.isCovered && !failure && (
        <PlayerPoster
          status={cover.status}
          posterUrl={cover.coverPoster}
          durationSeconds={durationSeconds}
          onPress={cover.press}
          onPosterLoad={cover.onPosterLoad}
          onPosterError={cover.onPosterError}
        />
      )}
      {hasCover && !cover.isCovered && !failure && (
        <ChromeSlot videoRef={videoRef} containerRef={wrapRef} onReady={onChromeReady} />
      )}
      {failure && (
        <VideoFailureOverlay failure={failure} src={src} size={size} onRetry={retry} />
      )}
    </div>
  );
}
