// Запись занятия по ссылке без входа (ADR-0204). Все маршруты @Public(): токен в пути —
// единственное, что даёт доступ. Адреса `/video` и `/video/poster` — под существующий
// плеер (VideoFilePlayer: кадр `${src}/poster`, скачивание `${src}?download=1`).
// Троттлинг — глобальный, бакет по IP (CLAUDE.md правило 4); мутирующий POST под
// CSRF-гвардом, как все. Токен в логах маскируется (logging/request-serializer.ts).
import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { DateTime } from 'luxon';
import type { PublicRecordingDto } from '@xuanxue/shared';
import { Public } from '../auth/auth.decorators';
import { ApiRoute } from '../common/api-route.decorator';
import { VideoDownloadQueryDto } from '../common/video-download-query.dto';
import { VIEW_VIDEO } from '../common/video-link';
import {
  posterResponse,
  setVideoRedirect,
  type RedirectResponseLike,
} from '../common/video-redirect';
import { PublicRecordingsService } from './public-recordings.service';

@Controller('public/recordings')
export class PublicRecordingsController {
  constructor(private readonly recordings: PublicRecordingsService) {}

  @Get(':token')
  @Public()
  @ApiRoute('GET /public/recordings/:token')
  get(@Param('token') token: string): Promise<PublicRecordingDto> {
    return this.recordings.get(token);
  }

  @Get(':token/video')
  @Public()
  async video(
    @Param('token') token: string,
    @Query() query: VideoDownloadQueryDto,
    @Res({ passthrough: true }) res: RedirectResponseLike,
  ): Promise<void> {
    const options = query.download ? { download: true } : VIEW_VIDEO;
    const url = await this.recordings.signedUrl(token, DateTime.utc(), options);
    setVideoRedirect(res, url, HttpStatus.FOUND);
  }

  @Get(':token/video/poster')
  @Public()
  async poster(
    @Param('token') token: string,
    @Res({ passthrough: true }) res: RedirectResponseLike,
  ): Promise<StreamableFile> {
    return posterResponse(res, await this.recordings.loadPoster(token));
  }

  @Post(':token/views')
  @Public()
  @ApiRoute('POST /public/recordings/:token/views')
  @HttpCode(HttpStatus.NO_CONTENT)
  views(@Param('token') token: string): Promise<void> {
    return this.recordings.countView(token);
  }
}
