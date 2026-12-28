// Тело POST /recording-uploads (ADR-0207): файл как у `POST /lesson-videos/uploads`
// плюс занятие, название и ссылка записи — проверки те же, что у `AddRecordingDto`,
// чтобы кривая ссылка отказала на старте, а не после загрузки двух гигабайт.
import {
  IsBoolean,
  IsInt,
  IsMongoId,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  ANSWER_VIDEO_LIMITS,
  LESSON_LIMITS,
  LESSON_VIDEO_LIMITS,
  type ApiRouteBody,
} from '@xuanxue/shared';
import { OptionalNotNull, TrimString } from '../../common/validation';

export class StartRecordingUploadDto implements ApiRouteBody<'POST /recording-uploads'> {
  @IsInt()
  @Min(1)
  @Max(LESSON_VIDEO_LIMITS.maxBytes)
  sizeBytes!: number;

  @IsString()
  @MaxLength(ANSWER_VIDEO_LIMITS.fingerprint)
  fingerprint!: string;

  @IsMongoId()
  lessonId!: string;

  @OptionalNotNull()
  @TrimString()
  @IsString()
  @MaxLength(LESSON_LIMITS.recordingTitle)
  title?: string;

  @OptionalNotNull()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(LESSON_LIMITS.url)
  url?: string;

  @OptionalNotNull()
  @IsBoolean()
  holdPost?: boolean;
}
