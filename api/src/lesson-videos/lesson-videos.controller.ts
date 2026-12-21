// Загрузка и раздача записи занятия файлом (ADR-0180, ADR-0165). Загрузка частями —
// только штат школы: старт (JSON), часть (сырое тело, video-uploads/
// video-upload-part-body.ts/app.setup.ts) и complete. GET — без @Roles: смотрит
// любой вошедший, доступ решает сервис (видео привязано к записи занятия,
// LessonVideosService.signedUrl), хендлер — VideoRedirectController.get
// (common/video-redirect.ts, доля с ExamVideosController): редирект на подписанную
// ссылку R2, байты идут мимо нашего инстанса (ADR-0057).
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { DateTime } from 'luxon';
import type {
  LessonVideoDto,
  LessonVideoShareLinkDto,
  LessonVideoShareStateDto,
  VideoUploadDto,
} from '@xuanxue/shared';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import { ApiRoute } from '../common/api-route.decorator';
import { VideoRedirectController } from '../common/video-redirect';
import type { UserLean } from '../users/users.service';
import { CompleteVideoUploadDto } from '../video-uploads/complete-video-upload.dto';
import { OpenShareLinkDto } from './dto/open-share-link.dto';
import { VideoPlaybackEventDto } from './dto/video-playback-event.dto';
import { PLAY_EVENTS_THROTTLE } from './play-events-throttle';
import { StartLessonVideoDto } from './dto/start-lesson-video.dto';
import { LessonVideoPlaybackService } from './lesson-video-playback.service';
import { LessonVideoShareService } from './lesson-video-share.service';
import { LessonVideoUploadsService } from './lesson-video-uploads.service';
import { LessonVideosService } from './lesson-videos.service';

interface RawBodyRequest {
  body?: unknown;
}

@Controller('lesson-videos')
export class LessonVideosController extends VideoRedirectController<UserLean> {
  constructor(
    service: LessonVideosService,
    private readonly uploads: LessonVideoUploadsService,
    private readonly share: LessonVideoShareService,
    private readonly playback: LessonVideoPlaybackService,
  ) {
    super(service);
  }

  // Старт — на литеральном `uploads`, а не на корне: `POST /lesson-videos` не
  // существует (check-route-collisions.mjs).
  @Post('uploads')
  @ApiRoute('POST /lesson-videos/uploads')
  @HttpCode(HttpStatus.CREATED)
  @Roles('teacher', 'assistant', 'admin')
  start(
    @Body() body: StartLessonVideoDto,
    @CurrentUser() user: UserLean,
  ): Promise<VideoUploadDto> {
    return this.uploads.start(user.id, body, DateTime.utc());
  }

  @Put(':id/parts/:n')
  @ApiRoute('PUT /lesson-videos/:id/parts/:n')
  @Roles('teacher', 'assistant', 'admin')
  uploadPart(
    @Param('id') id: string,
    @Param('n', ParseIntPipe) n: number,
    @Req() req: RawBodyRequest,
    @CurrentUser() user: UserLean,
  ): Promise<VideoUploadDto> {
    return this.uploads.uploadPart(id, user.id, n, req.body, DateTime.utc());
  }

  @Post(':id/complete')
  @ApiRoute('POST /lesson-videos/:id/complete')
  @HttpCode(HttpStatus.CREATED)
  @Roles('teacher', 'assistant', 'admin')
  complete(
    @Param('id') id: string,
    @Body() body: CompleteVideoUploadDto,
    @CurrentUser() user: UserLean,
  ): Promise<LessonVideoDto> {
    const { poster, codec } = body;
    return this.uploads.complete(id, user.id, DateTime.utc(), poster, codec);
  }

  // Ссылка на запись без входа (ADR-0204): прочитать, открыть (идемпотентно), закрыть (204).
  // Вызов открывает видео всему интернету по ссылке, поэтому только штат.
  @Get(':id/share-link')
  @ApiRoute('GET /lesson-videos/:id/share-link')
  @Roles('teacher', 'assistant', 'admin')
  getShareLink(@Param('id') id: string): Promise<LessonVideoShareStateDto> {
    return this.share.get(id);
  }

  @Post(':id/share-link')
  @ApiRoute('POST /lesson-videos/:id/share-link')
  @HttpCode(HttpStatus.OK)
  @Roles('teacher', 'assistant', 'admin')
  openShareLink(
    @Param('id') id: string,
    @Body() body: OpenShareLinkDto,
  ): Promise<LessonVideoShareLinkDto> {
    return this.share.open(id, body.lessonId);
  }

  @Delete(':id/share-link')
  @ApiRoute('DELETE /lesson-videos/:id/share-link')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Roles('teacher', 'assistant', 'admin')
  closeShareLink(@Param('id') id: string): Promise<void> {
    return this.share.close(id);
  }

  // Плеер сообщает, что запись пошла или не открылась (ADR-0206): без @Roles, как у GET
  // :id — доступ решает сервис по тому же правилу, что у просмотра.
  @Post(':id/play-events')
  @ApiRoute('POST /lesson-videos/:id/play-events')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle(PLAY_EVENTS_THROTTLE)
  recordPlayback(
    @Param('id') id: string,
    @Body() body: VideoPlaybackEventDto,
    @CurrentUser() user: UserLean,
  ): Promise<void> {
    return this.playback.recordForUser(id, user, body);
  }
}
