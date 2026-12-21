// Тело POST …/play-events (ADR-0206). Время до первого кадра обязательно только у
// «запись пошла»; верхнюю границу не отклоняем, а обрезаем в toVideoPlaybackEvent:
// зритель с очень медленной связью не должен терять свой запуск из-за 400.
import { IsIn, IsInt, Min, ValidateIf } from 'class-validator';
import {
  VIDEO_PLAYBACK_KINDS,
  type VideoPlaybackKind,
  type VideoPlaybackReport,
} from '@xuanxue/shared';

export class VideoPlaybackEventDto implements VideoPlaybackReport {
  @IsIn(VIDEO_PLAYBACK_KINDS)
  kind!: VideoPlaybackKind;

  @ValidateIf((dto: VideoPlaybackEventDto) => dto.kind === 'started')
  @IsInt()
  @Min(0)
  firstFrameMs?: number;
}
