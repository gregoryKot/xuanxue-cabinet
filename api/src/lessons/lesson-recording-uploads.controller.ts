// Загрузка записи занятия, привязанная к занятию (ADR-0207). Свой префикс, а не
// `/lesson-videos`: у того `GET :id` (редирект на видео) занимает путь `:id` рядом с
// литералами. Части файла идут прежним `PUT /lesson-videos/:id/parts/:n` — тот же
// протокол, второго пути для байтов нет. Роли — как у `POST /lessons/:id/recording`.
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { DateTime } from 'luxon';
import type {
  LessonDto,
  PendingRecordingUploadDto,
  VideoUploadDto,
} from '@xuanxue/shared';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import { ApiRoute } from '../common/api-route.decorator';
import type { UserLean } from '../users/users.service';
import { LessonVideoPendingService } from '../lesson-videos/lesson-video-pending.service';
import { CompleteVideoUploadDto } from '../video-uploads/complete-video-upload.dto';
import { ListRecordingUploadsDto } from './dto/list-recording-uploads.dto';
import { StartRecordingUploadDto } from './dto/start-recording-upload.dto';
import { LessonRecordingUploadsService } from './lesson-recording-uploads.service';

@Controller('recording-uploads')
@Roles('teacher', 'assistant', 'admin')
export class LessonRecordingUploadsController {
  constructor(
    private readonly uploads: LessonRecordingUploadsService,
    private readonly pending: LessonVideoPendingService,
  ) {}

  // Незаконченные загрузки того, кто спрашивает (ADR-0209): чужих здесь нет.
  @Get()
  @ApiRoute('GET /recording-uploads')
  listPending(
    @Query() query: ListRecordingUploadsDto,
    @CurrentUser() user: UserLean,
  ): Promise<PendingRecordingUploadDto[]> {
    return this.pending.list(user.id, query);
  }

  // Отмена своей незаконченной загрузки; готовая запись и чужая — 404 (ADR-0209).
  @Delete(':videoId')
  @ApiRoute('DELETE /recording-uploads/:videoId')
  @HttpCode(HttpStatus.NO_CONTENT)
  cancel(
    @Param('videoId') videoId: string,
    @CurrentUser() user: UserLean,
  ): Promise<void> {
    return this.pending.cancel(videoId, user.id, DateTime.utc());
  }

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
