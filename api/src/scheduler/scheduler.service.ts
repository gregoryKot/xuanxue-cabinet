// Единственная точка входа планировщика: здесь и только здесь строка `scheduler.tick`, которую ждёт
// RUNBOOK §2 п.4. Шаги идут по порядку: рассылка не раньше занятия, доставка и предпросмотр — не
// раньше рассылки. Ошибка шага остальных не блокирует (свой try/catch), итоговая строка печатается всегда.
import { Inject, Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DateTime } from 'luxon';
import { AnswerVideoSweepService } from '../answer-videos/answer-video-sweep.service';
import { BroadcastCancelNotifyService } from '../broadcasts/broadcast-cancel-notify.service';
import { BroadcastPlannerService } from '../broadcasts/broadcast-planner.service';
import { PreviewService } from '../broadcasts/preview.service';
import { DeliveryRunnerService } from '../deliveries/delivery-runner.service';
import { ManualPromptService } from '../deliveries/manual-prompt.service';
import { TEACHER_NOTIFIER, type TeacherNotifier } from '../deliveries/teacher-notifier';
import { ExamImageSweepService } from '../exam-images/exam-image-sweep.service';
import { ExamAttemptRetentionSweepService } from '../exams/exam-attempt-retention-sweep.service';
import { ExamDeadlineCloseService } from '../exams/exam-deadline-close.service';
import { LessonCancelNoticeService } from '../lessons/lesson-cancel-notice.service';
import { LessonPlannerService } from '../lessons/lesson-planner.service';
import { LessonReminderService } from '../lessons/lesson-reminder.service';
import { StorageOrphansService } from '../storage/storage-orphans.service';
import { RecordingPromptService } from '../lessons/recording-prompt.service';
import { RecordingReadyNoticeService } from '../lessons/recording-ready-notice.service';
import { RecordingUploadNoticeService } from '../lessons/recording-upload-notice.service';
import { MaterialNewNoticeService } from '../materials/material-new-notice.service';
import { PaymentReminderService } from '../payments/payment-reminder.service';
import { PaymentScreenshotSweepService } from '../payments/payment-screenshot-sweep.service';
import { UnreadExamBackfillService } from '../telegram/unread-exam-backfill.service';
import { SchedulerHeartbeat } from './scheduler-heartbeat';
import { runStep } from './scheduler-step';
import { VideoOrphansSweepService } from './video-orphans-sweep.service';
import { formatNoticeResults, runNoticeSteps } from './scheduler-notice-steps';
import { formatSweepResults, runSweepSteps } from './scheduler-sweep-steps';

@Injectable()
export class SchedulerService implements OnApplicationShutdown {
  private readonly logger = new Logger(SchedulerService.name);
  // Тик в полёте: SIGTERM (onApplicationShutdown) ждёт его, не обрывает («Деплой»).
  private inFlight: Promise<void> | null = null;

  constructor(
    private readonly plannerService: LessonPlannerService,
    private readonly broadcastPlanner: BroadcastPlannerService,
    private readonly broadcastCancelNotify: BroadcastCancelNotifyService,
    private readonly deliveryRunner: DeliveryRunnerService,
    private readonly previewService: PreviewService,
    private readonly recordingPromptService: RecordingPromptService,
    private readonly lessonReminderService: LessonReminderService,
    private readonly lessonCancelNoticeService: LessonCancelNoticeService,
    private readonly recordingReadyNoticeService: RecordingReadyNoticeService,
    private readonly materialNewNoticeService: MaterialNewNoticeService,
    private readonly manualPromptService: ManualPromptService,
    private readonly examDeadlineCloseService: ExamDeadlineCloseService,
    private readonly paymentReminderService: PaymentReminderService,
    private readonly unreadExamBackfill: UnreadExamBackfillService,
    private readonly examImageSweepService: ExamImageSweepService,
    private readonly videoOrphansSweep: VideoOrphansSweepService,
    private readonly paymentScreenshotSweepService: PaymentScreenshotSweepService,
    private readonly storageOrphansService: StorageOrphansService,
    private readonly answerVideoSweepService: AnswerVideoSweepService,
    private readonly examAttemptRetentionSweep: ExamAttemptRetentionSweepService,
    private readonly recordingUploadNotice: RecordingUploadNoticeService,
    @Inject(TEACHER_NOTIFIER) private readonly notifier: TeacherNotifier,
    private readonly heartbeat: SchedulerHeartbeat,
  ) {}

  // waitForCompletion: пропущенный запуск код не вызывает; heartbeat — RUNBOOK §8 п.4.
  @Cron(CronExpression.EVERY_MINUTE, { waitForCompletion: true })
  async tick(): Promise<void> {
    this.heartbeat.noteTickStarted(DateTime.utc());
    const run = this.runTick();
    this.inFlight = run;
    try {
      await run;
    } finally {
      this.inFlight = null;
      this.heartbeat.noteTickFinished(DateTime.utc());
    }
  }

  private async runTick(): Promise<void> {
    const now = DateTime.utc();
    const { created, removed } = (await this.step('занятия', now, (n) =>
      this.plannerService.plan(n),
    )) ?? { created: 0, removed: 0 };
    const { broadcasts } = (await this.step('рассылки', now, (n) =>
      this.broadcastPlanner.plan(n),
    )) ?? { broadcasts: 0 };
    const { claimed: cancelNotified } = (await this.step('отмены', now, (n) =>
      this.broadcastCancelNotify.notifyPending(n),
    )) ?? { claimed: 0 };
    const { sent, failed } = (await this.step('доставки', now, (n) =>
      this.deliveryRunner.run(n),
    )) ?? { sent: 0, failed: 0 };
    const { claimed: previewsClaimed } = (await this.step('предпросмотр', now, (n) =>
      this.previewService.sendPending(n),
    )) ?? { claimed: 0 };
    const { prompted: recordingsPrompted } = (await this.step('запись', now, (n) =>
      this.recordingPromptService.prompt(n),
    )) ?? { prompted: 0 };
    const notice = await runNoticeSteps((name, n, run) => this.step(name, n, run), now, {
      remind: (n) => this.lessonReminderService.remind(n),
      announceCancelled: (n) => this.lessonCancelNoticeService.announce(n),
      announceRecordings: (n) => this.recordingReadyNoticeService.announce(n),
      announceMaterials: (n) => this.materialNewNoticeService.announce(n),
      remindPayments: (n) => this.paymentReminderService.remind(n),
      backfillExamResults: () => this.unreadExamBackfill.backfill(),
      announceUploads: (n) => this.recordingUploadNotice.announce(n),
    });
    const { prompted: manualPrompted } = (await this.step('ручные каналы', now, (n) =>
      this.manualPromptService.prompt(n),
    )) ?? { prompted: 0 };
    // Блокер аудита 2026-09-15: без шага просроченную попытку не закрыл бы никто.
    const { closed: examAttemptsClosed } = (await this.step(
      'дедлайны экзаменов',
      now,
      (n) => this.examDeadlineCloseService.closeDue(n),
    )) ?? { closed: 0 };
    // Шесть шагов уборки по сроку — scheduler-sweep-steps.ts (файл на потолке).
    const sweep = await runSweepSteps((name, n, run) => this.step(name, n, run), now, {
      removeImageOrphans: (n) => this.examImageSweepService.removeOrphans(n),
      removeVideoOrphans: (n) => this.videoOrphansSweep.removeOrphans(n),
      removeExpiredScreenshots: (n) =>
        this.paymentScreenshotSweepService.removeExpired(n),
      sweepStorageOrphans: (n) => this.storageOrphansService.sweep(n),
      removeExpiredAnswerVideos: (n) => this.answerVideoSweepService.removeExpired(n),
      removeExpiredExamAttempts: (n) => this.examAttemptRetentionSweep.removeExpired(n),
    });

    this.logger.log(
      `scheduler.tick created=${created} removed=${removed} broadcasts=${broadcasts} ` +
        `cancelNotified=${cancelNotified} sent=${sent} failed=${failed} ` +
        `previews=${previewsClaimed} recordingPrompts=${recordingsPrompted} ${formatNoticeResults(notice)} ` +
        `manualPrompts=${manualPrompted} examAttemptsClosed=${examAttemptsClosed} ` +
        formatSweepResults(sweep),
    );
  }

  // Тело шага (try/catch, лог, уведомление о сбое) — scheduler-step.ts (файл на потолке).
  private step<T>(
    name: string,
    now: DateTime,
    run: (now: DateTime) => Promise<T>,
  ): Promise<T | undefined> {
    return runStep({ logger: this.logger, notifier: this.notifier }, name, now, run);
  }

  async onApplicationShutdown(): Promise<void> {
    if (this.inFlight) await this.inFlight;
  }
}
