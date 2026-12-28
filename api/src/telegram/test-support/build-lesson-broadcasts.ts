// Две рассылки, нужные LessonsService в спеках бота: запись и перенос ссылки.
import type { BroadcastModels } from '../../broadcasts/broadcast-models.provider';
import { LessonLinkRebuildService } from '../../broadcasts/lesson-link-rebuild.service';
import { RecordingBroadcastService } from '../../broadcasts/recording-broadcast.service';
import type { SettingsService } from '../../settings/settings.service';
import type { UsersService } from '../../users/users.service';

export function buildLessonBroadcasts(
  models: BroadcastModels,
  settings: SettingsService,
  users: UsersService,
) {
  // Записи бота всегда со ссылкой или file_id: наша ссылка без входа не нужна.
  const noPublicLink = {} as never;
  return {
    recordingBroadcast: new RecordingBroadcastService(
      models,
      settings,
      users,
      noPublicLink,
    ),
    lessonLinkRebuild: new LessonLinkRebuildService(models, settings, users),
  };
}
