import type { mongo } from 'mongoose';
import { seedSchoolClasses } from './0001-school-classes.migration';
import { fillSchoolZoomLinks } from './0003-school-zoom-links.migration';
import { attachChannelsToClasses } from './0004-attach-channels-to-classes.migration';
import { recordingTemplateWithoutDuration } from './0005-recording-template-without-duration.migration';
import { examItemsPublishedByDefault } from './0006-exam-items-published-by-default.migration';
import { invitedUsersActive } from './0007-invited-users-active.migration';
import { gradingWithoutRubric } from './0008-grading-without-rubric.migration';
import { profileNamedAt } from './0009-profile-named-at.migration';
import { dropUserTz } from './0010-drop-user-tz.migration';
import { notificationPrefsTeacherMessageRemoved } from './0011-notification-prefs-teacher-message-removed.migration';
import { notificationPrefsLessonSoonRemoved } from './0012-notification-prefs-lesson-soon-removed.migration';
import { seedExamForm1 } from './0013-exam-form-1.migration';
import { materialsWithoutPaidAccess } from './0014-materials-without-paid-access.migration';
import { examItemsWithoutHintCriteriaTags } from './0015-exam-items-without-hint-criteria-tags.migration';
import { paymentReminderTemplateWithoutSubscription } from './0016-payment-reminder-template-without-subscription.migration';
import { paymentReminderTemplateContact } from './0017-payment-reminder-template-contact.migration';
import { paymentReminderWithoutSchoolDay } from './0018-payment-reminder-without-school-day.migration';
import { fullSchoolSchedule } from './0019-full-school-schedule.migration';
import { paymentContactWithChannel } from './0020-payment-contact-with-channel.migration';
import { examVideosReady } from './0021-exam-videos-ready.migration';
import { scheduleByMoment } from './0022-school-schedule-by-moment.migration';
import { ownerDurations } from './0023-owner-durations.migration';
import { teachersClass } from './0024-teachers-class.migration';
import { reminderChoicesFromSelectedScope } from './0025-reminder-choices-from-selected-scope.migration';
import { channelTagsIntoClassLinks } from './0026-channel-tags-into-class-links.migration';
import { groupsFromLabels } from './0027-groups-from-labels.migration';
import { channelSwitchIntoLinks } from './0028-channel-switch-into-links.migration';
import { groupRouting } from './0029-group-routing.migration';
import { classGroupIds } from './0030-class-group-ids.migration';
import { personalChatsForTelegramUsers } from './0031-personal-chats-for-telegram-users.migration';
import { readGradedAttemptNotifications } from './0032-read-graded-attempt-notifications.migration';
import { recordingUploadNoticesBeforeRollout } from './0033-recording-upload-notices-before-rollout.migration';

// `mongo` — реэкспорт того же драйвера, что использует mongoose внутри
// (mongoose.mongo === require('mongodb')), поэтому тип `Db` совпадает
// с тем, что отдаёт `connection.db` — без второй копии пакета `mongodb`
// в дереве зависимостей.
type Db = mongo.Db;

// Реестр миграций Mongo. Порядок массива — порядок применения. `id` — ключ
// записи о применении в коллекции `migrations`; менять id уже закоммиченной
// миграции нельзя — раннер решит, что это новая, и применит её повторно.
//
// Номер 0002 пропущен намеренно: та миграция читала ссылки Zoom из переменной
// окружения и прожила сутки — ссылки оказались не секретом и переехали в сам
// репозиторий (ADR-0019, второе дополнение). На проде её id уже записан как
// применённый, поэтому номер не переиспользуется. По той же причине 0003 стоит
// в списке после 0004: 0004 уехала на прод раньше, чем нашлось решение по
// ссылкам, и порядок здесь описывает то, что уже случилось.
export interface Migration {
  id: string;
  /** Строки отчёта — что миграция поменяла или пропустила; раннер пишет их в
   * лог. Миграция 0019 пропустила слот молча, и «Цзибеньгун» на проде
   * заметил владелец, а не лог (2026-10-02). */
  up: (db: Db) => Promise<void | readonly string[]>;
}

export const MIGRATIONS: Migration[] = [
  seedSchoolClasses,
  attachChannelsToClasses,
  fillSchoolZoomLinks,
  recordingTemplateWithoutDuration,
  examItemsPublishedByDefault,
  invitedUsersActive,
  gradingWithoutRubric,
  profileNamedAt,
  dropUserTz,
  notificationPrefsTeacherMessageRemoved,
  notificationPrefsLessonSoonRemoved,
  seedExamForm1,
  materialsWithoutPaidAccess,
  examItemsWithoutHintCriteriaTags,
  paymentReminderTemplateWithoutSubscription,
  paymentReminderTemplateContact,
  paymentReminderWithoutSchoolDay,
  fullSchoolSchedule,
  paymentContactWithChannel,
  examVideosReady,
  scheduleByMoment,
  ownerDurations,
  teachersClass,
  reminderChoicesFromSelectedScope,
  channelTagsIntoClassLinks,
  groupsFromLabels,
  channelSwitchIntoLinks,
  groupRouting,
  classGroupIds,
  personalChatsForTelegramUsers,
  readGradedAttemptNotifications,
  recordingUploadNoticesBeforeRollout,
];
