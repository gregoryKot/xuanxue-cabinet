// Запись занятия файлом (ADR-0180). LessonModelModule — только модель занятий
// (доступ и уборщик смотрят, на что ссылаются записи), не LessonsModule целиком:
// LessonsModule сам импортирует этот модуль ради проверки `videoId` при добавлении
// записи (LessonsService.addRecording), полный импорт замкнул бы цикл — тот же
// приём, что у ExamVideosModule. StorageModule — ради FileStoreService/
// StorageOrphansService (ADR-0057/ADR-0079).
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { BroadcastModelModule } from '../broadcasts/broadcast-model.module';
import { ClassesModule } from '../classes/classes.module';
import { LessonModelModule } from '../lessons/lesson-model.module';
import { StorageModule } from '../storage/storage.module';
import { VideoUploadsModule } from '../video-uploads/video-uploads.module';
import { LessonVideoSweepService } from './lesson-video-sweep.service';
import { LessonVideoPendingService } from './lesson-video-pending.service';
import { LessonVideoPlaybackService } from './lesson-video-playback.service';
import { LessonVideoUploadsService } from './lesson-video-uploads.service';
import { LessonVideoRecord, LessonVideoSchema } from './lesson-video.schema';
import { LessonVideoShareService } from './lesson-video-share.service';
import { LessonVideosController } from './lesson-videos.controller';
import { LessonVideosService } from './lesson-videos.service';
import { PublicRecordingsController } from './public-recordings.controller';
import { PublicRecordingsService } from './public-recordings.service';

@Module({
  imports: [
    LessonModelModule,
    BroadcastModelModule, // стоит ли ссылка без входа в посте (ADR-0212); только модель
    ClassesModule, // название занятия для публичной записи (ADR-0204)
    StorageModule,
    VideoUploadsModule,
    MongooseModule.forFeature([
      { name: LessonVideoRecord.name, schema: LessonVideoSchema },
    ]),
  ],
  controllers: [LessonVideosController, PublicRecordingsController],
  providers: [
    LessonVideosService,
    LessonVideoUploadsService,
    LessonVideoSweepService,
    LessonVideoShareService,
    LessonVideoPlaybackService,
    LessonVideoPendingService,
    PublicRecordingsService,
  ],
  exports: [
    MongooseModule,
    LessonVideosService,
    LessonVideoSweepService,
    LessonVideoShareService, // рассылка записи открывает ссылку сама (ADR-0212)
    LessonVideoUploadsService, // загрузка занятия в LessonsModule (ADR-0207)
    LessonVideoPendingService, // список и отмена незаконченных загрузок (ADR-0209)
  ],
})
export class LessonVideosModule {}
