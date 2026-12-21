// Запись занятия по ссылке без входа (ADR-0204). Все три маршрута @Public(): токен
// в пути — единственное, что даёт доступ, роль и сессия не нужны. Троттлинг —
// глобальный, бакет по IP (CLAUDE.md правило 4): @SkipThrottle не ставим. Токен в
// логах маскируется (logging/request-serializer.ts), SECURITY §3.
import { Controller, Get, HttpStatus, Param, Res, StreamableFile } from '@nestjs/common';
import { DateTime } from 'luxon';
import type { PublicRecordingDto } from '@xuanxue/shared';
import { Public } from '../auth/auth.decorators';
import { ApiRoute } from '../common/api-route.decorator';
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
    @Res({ passthrough: true }) res: RedirectResponseLike,
  ): Promise<void> {
    const url = await this.recordings.openVideo(token, DateTime.utc());
    setVideoRedirect(res, url, HttpStatus.FOUND);
  }

  @Get(':token/poster')
  @Public()
  async poster(
    @Param('token') token: string,
    @Res({ passthrough: true }) res: RedirectResponseLike,
  ): Promise<StreamableFile> {
    return posterResponse(res, await this.recordings.loadPoster(token));
  }
}
