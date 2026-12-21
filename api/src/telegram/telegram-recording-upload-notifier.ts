// Плечо Telegram у итога загрузки записи (ADR-0210, порт — lessons/recording-upload-notifier.ts).
// Адресат — один учитель, который загружал; включён ли ему вид «Напоминание про запись»
// (`recording_request`), решает PersonalChats.chatFor: своей настройки не заводим.
// `false` у notify* — не доставлено (нет чата, сбой Telegram или 403): шаг снимет отметку и
// повторит, пока не кончится окно; блокировка бота выключает канал, и повторов дальше нет.
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  RecordingUploadNoticeTarget,
  RecordingUploadNotifier,
} from '../lessons/recording-upload-notifier';
import { PersonalChats } from './personal-chats';
import {
  lessonCabinetLink,
  recordingStalledMessage,
  recordingUploadedMessage,
} from './recording-upload-messages';
import { TelegramBotService } from './telegram-bot.service';

const NOTICE_KIND = 'recording_request';

@Injectable()
export class TelegramRecordingUploadNotifier implements RecordingUploadNotifier {
  constructor(
    private readonly personalChats: PersonalChats,
    private readonly bot: TelegramBotService,
    private readonly config: ConfigService,
  ) {}

  async hasChat(userId: string): Promise<boolean> {
    return (await this.personalChats.chatFor(userId, NOTICE_KIND)) !== null;
  }

  notifyReady(target: RecordingUploadNoticeTarget, startsInFuture: boolean) {
    return this.send(target, recordingUploadedMessage(target.label, startsInFuture));
  }

  notifyStalled(target: RecordingUploadNoticeTarget, percent: number) {
    const link = lessonCabinetLink(
      this.config.get<string>('PUBLIC_URL'),
      target.lessonId,
    );
    return this.send(target, recordingStalledMessage(target.label, percent, link));
  }

  private async send(
    target: RecordingUploadNoticeTarget,
    text: string,
  ): Promise<boolean> {
    const chat = await this.personalChats.chatFor(target.userId, NOTICE_KIND);
    if (!chat) return false;
    return this.bot.sendMessage(chat.chatId, text);
  }
}
