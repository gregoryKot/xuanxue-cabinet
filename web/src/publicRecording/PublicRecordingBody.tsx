// Готовая страница записи: заголовок, когда было занятие и плеер. От зрителя
// ничего не требуется, кроме «смотреть» (CLAUDE.md «Ноль нагрузки на ученика»).
import type { CSSProperties } from 'react';
import { publicRecordingVideoSrc, type PublicRecordingDto } from '@xuanxue/shared';
import { screenExplanationStyle, screenTitleStyle } from '../components/screenLayout';
import { VideoFilePlayer } from '../components/VideoFilePlayer';
import { describeRecording } from './publicRecordingText';

const blockStyle: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 6 };
const recordingTitleStyle: CSSProperties = { margin: 0, fontWeight: 500 };

interface PublicRecordingBodyProps {
  token: string;
  recording: PublicRecordingDto;
  onFirstPlay: () => void;
}

export function PublicRecordingBody({
  token,
  recording,
  onFirstPlay,
}: PublicRecordingBodyProps) {
  const caption = describeRecording(recording);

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
        onFirstPlay={onFirstPlay}
      />
    </>
  );
}
