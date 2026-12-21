// Провайдеры шага «итог загрузки записи» (ADR-0210): сам шаг и Telegram-плечо под токеном
// порта. Отдельным списком, а не строками в scheduler.module.ts: файл на потолке храповика.
import type { Provider } from '@nestjs/common';
import { RecordingUploadNoticeService } from '../lessons/recording-upload-notice.service';
import { RECORDING_UPLOAD_NOTIFIER } from '../lessons/recording-upload-notifier';
import { TelegramRecordingUploadNotifier } from '../telegram/telegram-recording-upload-notifier';

export const RECORDING_UPLOAD_NOTICE_PROVIDERS: Provider[] = [
  RecordingUploadNoticeService,
  { provide: RECORDING_UPLOAD_NOTIFIER, useClass: TelegramRecordingUploadNotifier },
];
