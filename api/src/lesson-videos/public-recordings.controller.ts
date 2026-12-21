// Запись занятия по ссылке без входа (ADR-0204). Все маршруты @Public(): токен в пути —
// единственное, что даёт доступ. Адреса `/video` и `/video/poster` — под существующий
// плеер (VideoFilePlayer: кадр `${src}/poster`, скачивание `${src}?download=1`).
// Троттлинг — глобальный, бакет по IP (CLAUDE.md правило 4); мутирующий POST под
// CSRF-гвардом, как все. Токен в логах маскируется (logging/request-serializer.ts).
import {
  Body,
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
import { Throttle } from '@nestjs/throttler';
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
import { VideoPlaybackEventDto } from './dto/video-playback-event.dto';
import { LessonVideoPlaybackService } from './lesson-video-playback.service';
import { PublicRecordingsService } from './public-recordings.service';

// Счётчик пишет в базу: строже глобального лимита (120/мин по IP), тот же профиль, что у
// client-errors и join/check. Просмотров с одного адреса в минуту нужно немного: плеер
// шлёт запрос один раз на запуск.
const VIEWS_THROTTLE = { default: { limit: 5, ttl: 60_000 } };
// Сообщения плеера (ADR-0205): запуск и сбой — два на просмотр, но за минуту с одного
// адреса (общий вайфай класса, NAT) их может прийти больше, чем просмотров.
const PLAY_EVENTS_THROTTLE = { default: { limit: 10, ttl: 60_000 } };

// Адреса `:token/video` и `:token/video/poster` — под VideoFilePlayer (кадр
// `${src}/poster`); литералами, чтобы их читал check-route-collisions.
@Controller('public/recordings')
export class PublicRecordingsController {
  constructor(
    private readonly recordings: PublicRecordingsService,
    private readonly playback: LessonVideoPlaybackService,
  ) {}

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
  @Throttle(VIEWS_THROTTLE)
  @ApiRoute('POST /public/recordings/:token/views')
  @HttpCode(HttpStatus.NO_CONTENT)
  views(@Param('token') token: string): Promise<void> {
    return this.recordings.countView(token);
  }

  // Бакет троттлинга — IP (токен неверифицирован, CLAUDE.md правило 4); отказ любого
  // рода — тот же 404, что у остальных адресов записи.
  @Post(':token/play-events')
  @Public()
  @Throttle(PLAY_EVENTS_THROTTLE)
  @ApiRoute('POST /public/recordings/:token/play-events')
  @HttpCode(HttpStatus.NO_CONTENT)
  playEvents(
    @Param('token') token: string,
    @Body() body: VideoPlaybackEventDto,
  ): Promise<void> {
    return this.playback.recordForToken(token, body);
  }
}
