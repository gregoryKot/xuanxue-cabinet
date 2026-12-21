// Загрузка записи занятия, привязанная к занятию (ADR-0207). Свой префикс, а не
// `/lesson-videos`: у того `GET :id` (редирект на видео) занимает путь `:id` рядом с
// литералами. Части файла идут прежним `PUT /lesson-videos/:id/parts/:n` — тот же
// протокол, второго пути для байтов нет. Роли — как у `POST /lessons/:id/recording`.
import { Body, Controller, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { DateTime } from 'luxon';
import type { LessonDto, VideoUploadDto } from '@xuanxue/shared';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import { ApiRoute } from '../common/api-route.decorator';
import type { UserLean } from '../users/users.service';
import { CompleteVideoUploadDto } from '../video-uploads/complete-video-upload.dto';
import { StartRecordingUploadDto } from './dto/start-recording-upload.dto';
import { LessonRecordingUploadsService } from './lesson-recording-uploads.service';

@Controller('recording-uploads')
@Roles('teacher', 'assistant', 'admin')
export class LessonRecordingUploadsController {
  constructor(private readonly uploads: LessonRecordingUploadsService) {}

  @Post()
  @ApiRoute('POST /recording-uploads')
  @HttpCode(HttpStatus.CREATED)
  start(
    @Body() body: StartRecordingUploadDto,
    @CurrentUser() user: UserLean,
  ): Promise<VideoUploadDto> {
    return this.uploads.start(user.id, body, DateTime.utc());
  }

  @Post(':videoId/complete')
  @ApiRoute('POST /recording-uploads/:videoId/complete')
  @HttpCode(HttpStatus.CREATED)
  complete(
    @Param('videoId') videoId: string,
    @Body() body: CompleteVideoUploadDto,
    @CurrentUser() user: UserLean,
  ): Promise<LessonDto> {
    return this.uploads.complete(videoId, user.id, body, DateTime.utc());
  }
}
