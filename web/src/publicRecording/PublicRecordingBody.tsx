// Готовая страница записи: заголовок, когда было занятие и плеер. От зрителя
// ничего не требуется, кроме «смотреть» (CLAUDE.md «Ноль нагрузки на ученика»).
import { useState, type CSSProperties } from 'react';
import { publicRecordingVideoSrc, type PublicRecordingDto } from '@xuanxue/shared';
import { publicRecordingPlaybackSender } from '../api/playbackReport';
import { screenExplanationStyle, screenTitleStyle } from '../components/screenLayout';
import { VideoFilePlayer } from '../components/VideoFilePlayer';
import { describeRecording } from './publicRecordingText';

const blockStyle: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 6 };
const recordingTitleStyle: CSSProperties = { margin: 0, fontWeight: 500 };

interface PublicRecordingBodyProps {
  token: string;
  recording: PublicRecordingDto;
  onFirstPlay: () => void;
  /** Плеер отказал: страница проверяет, не закрыли ли ссылку. */
  onPlayerFailure: () => void;
}

export function PublicRecordingBody({
  token,
  recording,
  onFirstPlay,
  onPlayerFailure,
}: PublicRecordingBodyProps) {
  // «Сейчас» один раз на показ страницы: год в дате не должен меняться на глазах.
  const [now] = useState(() => new Date().toISOString());
  const caption = describeRecording(recording, now);

  return (
    <>
      <div style={blockStyle}>
        <h1 style={screenTitleStyle}>{caption.heading}</h1>
        {caption.topic && <p style={screenExplanationStyle}>{caption.topic}</p>}
        <p style={screenExplanationStyle}>{caption.when}</p>
      </div>
      {caption.recordingTitle && (
        <p style={recordingTitleStyle}>{caption.recordingTitle}</p>
      )}
      <VideoFilePlayer
        src={publicRecordingVideoSrc(token)}
        title={caption.recordingTitle ?? caption.heading}
        size="full"
        hasCover
        onFirstPlay={onFirstPlay}
        onFailure={onPlayerFailure}
        reportPlayback={publicRecordingPlaybackSender(token)}
        // Без кадра атрибут не ставится: иначе браузер просит файл и получает 404.
        poster={recording.hasPoster ? undefined : null}
      />
    </>
  );
}
