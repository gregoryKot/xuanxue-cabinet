// Общие типы и константы для api и web (CLAUDE.md, раздел «Структура и слои»:
// общий код — сразу в shared, а не копипастой между пакетами).

export type { ApiErrorBody, ApiErrorCode } from './api-error';
export type {
  Weekday,
  ChannelType,
  ClassFormat,
  LessonStatus,
  BroadcastKind,
  BroadcastStatus,
  DeliveryStatus,
  RuleEveryWeeks,
  ScheduleRule,
  Recording,
} from './domain';
export {
  WEEKDAYS,
  WEEKDAY_LABELS_RU,
  CHANNEL_TYPES,
  CLASS_FORMATS,
  LESSON_STATUSES,
  BROADCAST_KINDS,
  BROADCAST_STATUSES,
  DELIVERY_STATUSES,
  DELIVERY_RETRY_DELAYS_MIN,
  DELIVERY_STALE_LOCK_MIN,
  SCHOOL_TZ,
  RULE_TIME_RE,
  EVERY_WEEK,
  EVERY_TWO_WEEKS,
  RULE_EVERY_WEEKS,
  DEFAULT_LEAD_MINUTES,
  PLANNING_HORIZON_WEEKS,
  DEFAULT_PREVIEW_MINUTES,
  DEFAULT_LESSON_REMINDER_MINUTES,
  DEFAULT_NEWCOMER_CONTACT,
  DEFAULT_PAYMENT_CONTACT,
} from './domain';
export {
  RULE_DATE_RE,
  EVERY_WEEKS_LABELS_RU,
  EVERY_TWO_WEEKS_NOTE_RU,
  WEEKDAY_ACCUSATIVE_RU,
  weekdayOfDate,
  ruleRecurrenceError,
} from './schedule-recurrence';
export type { TemplatePlaceholder, TemplateValues } from './templates';
export {
  TEMPLATE_PLACEHOLDERS,
  PAYMENT_REMINDER_PLACEHOLDERS,
  renderTemplate,
  findUnknownPlaceholders,
} from './templates';
export type { TemplateKind } from './default-templates';
export { TEMPLATE_KINDS, DEFAULT_TEMPLATES } from './default-templates';
export { formatDurationRu } from './format-duration';
export { type PluralForms, formatDaysRu, formatYearsRu, pluralRu } from './plural-ru';
export { formatShareViews } from './share-views';
export {
  type BulkDeleteFailure,
  type BulkDeleteInput,
  type BulkDeleteResult,
  BULK_DELETE_MAX_IDS,
} from './bulk-delete';
export type { TagSummaryDto, ListTagsQuery } from './tags';
export { TAG_LIMITS, normalizeTags, parseTagsText } from './tags';
export type {
  UserRole,
  UserStatus,
  TelegramLoginInput,
  RequestEmailLoginInput,
  VerifyEmailLoginInput,
  AuthConfigDto,
} from './auth';
export type { MeDto, SetActingModeInput, SetNoTelegramInput } from './me';
export {
  STUDENT_MODE_PAYMENT_MESSAGE,
  STUDENT_MODE_STAFF_ONLY_MESSAGE,
  TEACHER_MODE_ADMIN_ONLY_MESSAGE,
} from './me';
export type {
  NativeAccountResponse,
  NativeCallbackErrorCode,
  NativeErrorCode,
  NativeRevokeInput,
  NativeTokenInput,
  NativeTokenResponse,
} from './native-auth';
export {
  NATIVE_ATTEMPT_LIFETIME_SEC,
  NATIVE_ATTEMPT_PARAM,
  NATIVE_CALLBACK_ERROR_CODES,
  NATIVE_CANCEL_PARAM,
  NATIVE_CHALLENGE_METHOD,
  NATIVE_CLIENT_ID,
  NATIVE_CODE_LIFETIME_SEC,
  NATIVE_CONTINUATION_PATH,
  NATIVE_CONTINUE_ENDPOINT_PATH,
  NATIVE_CREDENTIAL_LIFETIME_SEC,
  NATIVE_ERROR_CODES,
  NATIVE_GRANT_TYPE,
  NATIVE_REDIRECT_URI,
  NATIVE_RENEW_THRESHOLD_SEC,
  NATIVE_RESPONSE_TYPE,
  NATIVE_SCOPE,
  NATIVE_TOKEN_TYPE,
  NATIVE_TOKEN_TYPE_HINT,
} from './native-auth';
export type { HomeTileKey, SetHomeTilesInput } from './home-tiles';
export {
  HOME_TILES,
  HOME_TILES_MAX,
  STAFF_HOME_TILES,
  STUDENT_HOME_TILES,
  buildHomeTilesInput,
  normalizeHomeHiddenTiles,
} from './home-tiles';
export type { VerifyEmailCodeInput } from './email-login-code';
export {
  EMAIL_LOGIN_CODE_LENGTH,
  EMAIL_LOGIN_CODE_RE,
  EMAIL_LOGIN_CODE_INVALID_MESSAGE,
  EMAIL_LOGIN_TOKEN_TTL_MIN,
  EMAIL_LOGIN_RESEND_COOLDOWN_MIN,
} from './email-login-code';
export type { GoogleLoginInput } from './google-login';
export {
  GOOGLE_LOGIN_START_PATH,
  GOOGLE_LOGIN_CALLBACK_PATH,
  GOOGLE_OAUTH_STATE_RE,
  GOOGLE_OAUTH_CODE_RE,
  GOOGLE_LOGIN_NOT_AVAILABLE_MESSAGE,
  GOOGLE_LOGIN_FAILED_MESSAGE,
  GOOGLE_EMAIL_NEEDS_EMAIL_LOGIN_MESSAGE,
  GOOGLE_OTHER_ACCOUNT_MESSAGE,
  GOOGLE_INTENT_QUERY_PARAM,
  GOOGLE_LINK_INTENT,
  GOOGLE_LINK_TAKEN_MESSAGE,
  GOOGLE_LINK_OTHER_MESSAGE,
  GOOGLE_LINK_SESSION_MESSAGE,
  GOOGLE_NOT_LINKED_MESSAGE,
} from './google-login';
export type { TelegramOidcLoginInput } from './telegram-oidc';
export {
  TELEGRAM_OIDC_START_PATH,
  TELEGRAM_LOGIN_CALLBACK_PATH,
  TELEGRAM_OIDC_STATE_RE,
  TELEGRAM_OIDC_CODE_RE,
  TELEGRAM_LOGIN_FAILED_MESSAGE,
  TELEGRAM_OIDC_NOT_AVAILABLE_MESSAGE,
} from './telegram-oidc';
export type { LinkEmailInput, ConfirmEmailInput } from './email-link';
export {
  EMAIL_CONFIRM_TOKEN_RE,
  EMAIL_LINK_TAKEN_MESSAGE,
  EMAIL_LINK_OTHER_EMAIL_MESSAGE,
  EMAIL_CONFIRM_RESEND_TOO_SOON_MESSAGE,
  EMAIL_CONFIRM_EXPIRED_MESSAGE,
} from './email-link';
export {
  USER_ROLES,
  ROLE_LABELS,
  isStaffRole,
  USER_STATUSES,
  NO_INVITE_LINK_MESSAGE,
  ACCESS_MESSAGE,
  EMAIL_LOGIN_NOT_AVAILABLE_MESSAGE,
  EMAIL_LOGIN_EXPIRED_MESSAGE,
  EMAIL_LOGIN_QUOTA_MESSAGE,
  EMAIL_LOGIN_SEND_FAILED_MESSAGE,
} from './auth';
export { WIKI_ENTRY_PATH, WIKI_RETURN_TO_PARAM } from './wiki-entry';
export type { UpdateMyProfileInput } from './person-name';
export {
  NEW_PERSON_NAME,
  PERSON_NAME_PART_MAX,
  joinPersonName,
  splitPersonName,
} from './person-name';
export { APP_VERSION_HEADER } from './app-version';
export { CSRF_HEADER, isMutatingMethod } from './csrf';
export type { ClientErrorKind, ReportClientErrorInput } from './client-errors';
export {
  CLIENT_ERROR_KINDS,
  CLIENT_ERROR_LIMITS,
  CLIENT_ERROR_PATH_RE,
  clampClientErrorText,
} from './client-errors';
export type {
  ClassDto,
  CreateClassInput,
  UpdateClassInput,
  ListClassesQuery,
  ScheduleRuleDto,
  ScheduleRuleInput,
} from './classes';
export {
  CLASS_LIMITS,
  LIST_LIMIT_DEFAULT,
  LIST_LIMIT_MAX,
  NULLABLE_CLASS_FIELDS,
  CLASS_NOT_FOUND_MESSAGE,
} from './classes';
export { classDisplayName } from './class-name';
export type { GroupDto, GroupInput } from './groups';
export {
  DEFAULT_GROUP_NAMES,
  GROUP_LIMITS,
  GROUP_NOT_FOUND_MESSAGE,
  groupNameKey,
  joinGroupNames,
} from './groups';
export type {
  RecordingDto,
  LessonDto,
  ListLessonsQuery,
  CreateLessonInput,
  UpdateLessonInput,
  AddRecordingInput,
  MyLessonDto,
  ListMyLessonsQuery,
} from './lessons';
export type {
  ArchivedRecordingDto,
  MyArchivedLessonDto,
  ListMyArchivedLessonsQuery,
} from './my-lessons-archive';
export type {
  ExamItemKind,
  ExamItemStatus,
  ExamItemOptionDto,
  ExamItemOptionInput,
  ExamItemDto,
  CreateExamItemInput,
  UpdateExamItemInput,
  ListExamItemsQuery,
} from './exam-items';
export {
  EXAM_ITEM_KINDS,
  EXAM_ITEM_STATUSES,
  EXAM_ITEM_LIMITS,
  EXAM_ITEM_NOT_FOUND_MESSAGE,
  NULLABLE_EXAM_ITEM_FIELDS,
  OPTION_CONTENT_REQUIRED_MESSAGE,
  OPTION_ONE_MEDIA_MESSAGE,
  ITEM_ONE_VIDEO_SOURCE_MESSAGE,
  ASK_REASON_KIND_MESSAGE,
} from './exam-items';
export type {
  ExamStatus,
  ExamBlockDto,
  ExamBlockInput,
  ExamDto,
  CreateExamInput,
  UpdateExamInput,
  ListExamsQuery,
} from './exams';
export { formatOptionLabel } from './exam-option-label';
export {
  EXAM_STATUSES,
  NULLABLE_EXAM_FIELDS,
  EXAM_LIMITS,
  EXAM_NOT_FOUND_MESSAGE,
  EXAM_DUE_PASSED_MESSAGE,
} from './exams';
export type {
  ExamAttemptStatus,
  AttemptOptionDto,
  AttemptQuestionDto,
  AttemptBlockDto,
  AttemptAnswerDto,
  ExamAttemptDto,
  ExamAttemptCountDto,
  SaveAttemptAnswersInput,
  ListAttemptsQuery,
} from './exam-attempts';
export type { ExamAttemptQueueItemDto } from './exam-attempt-queue';
export {
  EXAM_ATTEMPT_STATUSES,
  ATTEMPT_LIMITS,
  EXAM_ATTEMPT_RETENTION_YEARS,
  ATTEMPT_NOT_FOUND_MESSAGE,
  ATTEMPT_NOT_FOUND_BOT_MESSAGE,
  EXAM_NOT_PUBLISHED_MESSAGE,
  ATTEMPT_NOT_IN_PROGRESS_MESSAGE,
  ATTEMPT_EXPIRED_MESSAGE,
  ATTEMPT_UNKNOWN_ITEM_MESSAGE,
  ATTEMPT_SAVE_CONFLICT_MESSAGE,
} from './exam-attempts';
export {
  ATTEMPT_REASON_LABEL,
  isReasonMissing,
  findMissingReasonNumbers,
  formatMissingReasonMessage,
} from './exam-attempt-reason';
export {
  type ExamMediaKind,
  type ExamMediaDto,
  type AddExamMediaLinkInput,
  type AddExamMediaManualInput,
  EXAM_MEDIA_KINDS,
  EXAM_MEDIA_LIMITS,
  EXAM_MEDIA_INVALID_URL_MESSAGE,
  EXAM_MEDIA_ATTEMPT_GRADED_MESSAGE,
  EXAM_MEDIA_ATTEMPT_NOT_CONSUMED_MESSAGE,
  EXAM_MEDIA_LINK_RACE_MESSAGE,
  EXAM_MEDIA_ITEM_NOT_FOUND_MESSAGE,
  EXAM_MEDIA_NOT_FOUND_MESSAGE,
  EXAM_MEDIA_NO_BOT_CHAT_MESSAGE,
  EXAM_MEDIA_SEND_FAILED_MESSAGE,
} from './exam-media';
export type {
  ExamImageContentType,
  ExamImageDto,
  ExamImageStatsDto,
} from './exam-images';
export {
  EXAM_IMAGE_CONTENT_TYPES,
  EXAM_IMAGE_LIMITS,
  EXAM_IMAGE_EMPTY_MESSAGE,
  EXAM_IMAGE_UNSUPPORTED_MESSAGE,
  EXAM_IMAGE_TOO_LARGE_MESSAGE,
  EXAM_IMAGE_NOT_FOUND_MESSAGE,
} from './exam-images';
export type {
  ExamVideoContentType,
  ExamVideoDto,
  ExamVideoStatsDto,
  ReplaceExamVideoInput,
  VideoDownloadQuery,
  StartExamVideoInput,
} from './exam-videos';
export type {
  CompleteVideoUploadInput,
  SetVideoCodecInput,
  SetVideoPosterInput,
  VideoCodec,
  VideoUploadDto,
} from './video-uploads';
export {
  H264_VIDEO_CODEC,
  VIDEO_CODECS,
  VIDEOS_CODEC_PENDING_BATCH,
  VIDEO_POSTER_LIMITS,
  VIDEO_POSTER_NOT_JPEG_MESSAGE,
  VIDEO_POSTER_TOO_LARGE_MESSAGE,
  VIDEO_POSTER_NOT_FOUND_MESSAGE,
  VIDEOS_WITHOUT_POSTER_BATCH,
} from './video-uploads';
export {
  EXAM_VIDEO_CONTENT_TYPES,
  EXAM_VIDEO_LIMITS,
  EXAM_VIDEO_EMPTY_MESSAGE,
  EXAM_VIDEO_UNSUPPORTED_MESSAGE,
  EXAM_VIDEO_TOO_LARGE_MESSAGE,
  EXAM_VIDEO_NOT_FOUND_MESSAGE,
  VIDEO_DOWNLOAD_QUERY_PARAM,
  VIDEO_DOWNLOAD_QUERY_VALUE,
  EXAM_VIDEO_UPLOADING_MESSAGE,
} from './exam-videos';
export type { LessonVideoDto, StartLessonVideoInput } from './lesson-videos';
export type {
  ListRecordingUploadsQuery,
  PendingRecordingUploadDto,
  StartRecordingUploadInput,
} from './recording-uploads';
export {
  LESSON_VIDEO_LIMITS,
  LESSON_VIDEO_TOO_LARGE_MESSAGE,
  LESSON_VIDEO_UPLOADING_MESSAGE,
  LESSON_VIDEO_NOT_FOUND_MESSAGE,
  LESSON_VIDEO_NOT_ATTACHED_MESSAGE,
} from './lesson-videos';
export type {
  StartAnswerVideoInput,
  AnswerVideoUploadDto,
  AnswerVideoStatsDto,
} from './answer-videos';
export {
  ANSWER_VIDEO_LIMITS,
  ANSWER_VIDEO_RETENTION,
  ANSWER_VIDEO_TOO_LARGE_MESSAGE,
  ANSWER_VIDEO_PART_INVALID_MESSAGE,
  ANSWER_VIDEO_PARTS_MISSING_MESSAGE,
  ANSWER_VIDEO_NOT_FOUND_MESSAGE,
  ANSWER_VIDEO_FIRST_PART_REQUIRED_MESSAGE,
} from './answer-videos';
export { FILE_STORAGE_OFF_MESSAGE, FILE_STORAGE_FAILED_MESSAGE } from './file-store';
export type {
  MaterialFileContentType,
  MaterialFileDto,
  UploadMaterialFileQuery,
} from './material-files';
export {
  MATERIAL_FILE_CONTENT_TYPES,
  MATERIAL_FILE_UPLOAD_CONTENT_TYPES,
  MATERIAL_FILE_DOCX_CONTENT_TYPE,
  MATERIAL_FILE_EPUB_CONTENT_TYPE,
  MATERIAL_FILE_RTF_CONTENT_TYPE,
  MATERIAL_FILE_RTF_ALT_CONTENT_TYPE,
  MATERIAL_FILE_LIMITS,
  MATERIAL_FILE_EMPTY_MESSAGE,
  MATERIAL_FILE_UNSUPPORTED_MESSAGE,
  MATERIAL_FILE_TOO_LARGE_MESSAGE,
  MATERIAL_FILE_NOT_FOUND_MESSAGE,
} from './material-files';
export type { ExamItemStatsDto, ExamItemStatsSummaryDto } from './exam-item-stats';
export type {
  ExamStatsDto,
  ExamStatsAutoCheckDto,
  ExamStatsQuestionDto,
  ExamStatsTrapDto,
  ExamStatsMonthDto,
  ExamStatsOutcomeCounts,
} from './exam-stats';
export {
  EXAM_STATS_QUESTIONS_LIMIT,
  EXAM_STATS_MONTHS_LIMIT,
  EXAM_STATS_MIN_ANSWERS,
  EXAM_STATS_SCORE_BUCKETS,
} from './exam-stats';
export type { MyExamDto, ListMyExamsQuery, MyExamAction } from './my-exams';
export {
  myExamAttemptsLeft,
  getMyExamAction,
  willRetryDeletePreviousAttempt,
  firstUnansweredQuestionIndex,
} from './my-exams';
export { describeExamTime, describeAttemptDeadline, isExamDuePassed } from './exam-time';
export { formatExamDueAt } from './exam-due-line';
export { endOfDayInZoneIso } from './end-of-day';
export {
  EXAM_IN_PROGRESS_LABEL,
  EXAM_START_CONFIRM_TITLE,
  EXAM_START_CONFIRM_LABEL,
  EXAM_START_CANCEL_LABEL,
  EXAM_RETRY_DELETE_CONFIRM_TITLE,
  EXAM_RETRY_DELETE_CONFIRM_LABEL,
  EXAM_RETRY_DELETE_FACT,
  ATTEMPTS_ALLOWED_TIP,
  buildExamStartWarning,
  buildExamRetryDeleteWarning,
} from './exam-time-notice';
export type {
  AttemptOptionCheckDto,
  AttemptReviewOptionDto,
  AttemptReviewQuestionDto,
  AttemptReviewBlockDto,
  AttemptReviewDto,
  GradingOutcome,
  PutGradingInput,
  ExamGradingDto,
} from './exam-grading';
export {
  GRADING_OUTCOMES,
  DELETED_USER_NAME,
  GRADING_LIMITS,
  ATTEMPT_NOT_SUBMITTED_MESSAGE,
  ATTEMPT_NO_ANSWER_TEXT,
} from './exam-grading';
export {
  NULLABLE_LESSON_FIELDS,
  LESSON_LIMITS,
  LESSON_DEFAULT_DURATION_MIN,
  MY_LESSONS_LIMIT_DEFAULT,
  MY_LESSONS_LIMIT_MAX,
} from './lessons';
export { MY_ARCHIVE_LIMIT_DEFAULT, MY_ARCHIVE_LIMIT_MAX } from './my-lessons-archive';
export { WEEK_TOPIC_MAX_IDS } from './week-topic';
export type { SetLessonsTopicInput, SetLessonsTopicResult } from './week-topic';
export {
  PUBLIC_LESSONS_LIMIT_MAX,
  PUBLIC_LESSONS_LIMIT_DEFAULT,
  PUBLIC_LESSONS_WINDOW_MAX_WEEKS,
} from './public-lessons';
export type { PublicLessonDto, ListPublicLessonsQuery } from './public-lessons';
export type {
  LessonVideoShareLinkDto,
  LessonVideoShareStateDto,
  PublicRecordingDto,
} from './public-recordings';
export {
  PUBLIC_RECORDING_BAD_ADDRESS_MESSAGE,
  PUBLIC_RECORDING_NOT_FOUND_MESSAGE,
  PUBLIC_RECORDING_PATH_PREFIX,
  PUBLIC_RECORDING_TOKEN_BYTES,
  PUBLIC_RECORDING_TOKEN_PATTERN,
  publicRecordingPath,
  publicRecordingVideoSrc,
} from './public-recordings';
export type {
  ChannelConfig,
  ChannelDto,
  CreateChannelInput,
  UpdateChannelInput,
  ListChannelsQuery,
  ChannelTestResult,
} from './channels';
export {
  isTelegramChannelConfig,
  isVkChannelConfig,
  CHANNEL_LIMITS,
  CHANNEL_NOT_FOUND_MESSAGE,
} from './channels';
export type {
  BroadcastDto,
  DeliveryDto,
  CreateBroadcastInput,
  ListBroadcastsQuery,
  ListDeliveriesQuery,
} from './broadcasts';
export {
  BROADCAST_LIMITS,
  JOURNAL_RANGE_MAX_WEEKS,
  IDEMPOTENCY_KEY_LIMITS,
  IDEMPOTENCY_KEY_RE,
} from './broadcasts';
export type { BoardNotice, MyBoardDto } from './board';
export { isBoardNoticeActive } from './board';
export type {
  PaymentReminderSettings,
  SettingsDto,
  UpdateSettingsInput,
  PreviewTemplateInput,
  PreviewTemplateResult,
} from './settings';
export {
  SETTINGS_LIMITS,
  NULLABLE_SETTINGS_FIELDS,
  DEFAULT_PAYMENT_REMINDER,
} from './settings';
export type { SummaryDto } from './summary';
export { SUMMARY_PERIOD_DAYS } from './summary';
export type {
  LessonRecordingSummaryDto,
  RecordingUploadsSummaryDto,
} from './lesson-recording-summary';
export type {
  VideoPlaybackEvent,
  VideoPlaybackKind,
  VideoPlaybackReport,
  VideoPlaybackSummaryDto,
} from './video-playback';
export { VIDEO_PLAYBACK_KINDS, toVideoPlaybackEvent } from './video-playback';
export {
  RECORDING_SUMMARY_PERIOD_DAYS,
  formatRecordingSummary,
} from './lesson-recording-summary';
export {
  type UserDto,
  type ListUsersQuery,
  type UpdateUserRolesInput,
  type UpdateUserStatusInput,
  type TeacherOptionDto,
  USER_NOT_FOUND_MESSAGE,
  SELF_DEMOTE_MESSAGE,
  LAST_ADMIN_MESSAGE,
  SELF_BLOCK_MESSAGE,
  LAST_ADMIN_BLOCK_MESSAGE,
  SELF_DELETE_MESSAGE,
  LEADER_NOT_FOUND_MESSAGE,
} from './users';
export {
  type InviteLinkDto,
  type JoinByInviteInput,
  type CheckInviteResultDto,
  INVITE_CODE_RE,
  INVITE_TELEGRAM_START_PREFIX,
  INVITE_QUERY_PARAM,
  INVITE_LINK_NOT_AVAILABLE_MESSAGE,
  INVITE_LINK_INVALID_MESSAGE,
} from './invite-link';
export type { TelegramLinkCodeDto } from './telegram-link';
export {
  TELEGRAM_LINK_CODE_RE,
  TELEGRAM_LINK_START_PREFIX,
  TELEGRAM_LINK_NOT_AVAILABLE_MESSAGE,
  TELEGRAM_LINK_CODE_INVALID_MESSAGE,
  TELEGRAM_LINK_TAKEN_MESSAGE,
  TELEGRAM_LINK_OTHER_TELEGRAM_MESSAGE,
} from './telegram-link';
export {
  type PrivacyRecipientId,
  BACKUP_RETENTION_DAYS,
  NOTIFICATION_RETENTION_DAYS,
  PRIVACY_ACCESS_REPLY_DAYS,
  PRIVACY_PATH,
  PRIVACY_RECIPIENTS,
} from './privacy';
export { FIELD_LABELS_RU } from './field-labels';
export type {
  NotificationKind,
  NotificationPrefsDto,
  UpdateNotificationPrefsInput,
} from './notifications';
export {
  NOTIFICATION_KINDS,
  NOTIFICATION_LABELS,
  NOTIFICATION_HINTS,
  defaultNotifications,
  isNotificationKind,
  rolesWithNotification,
} from './notifications';
export { availableNotifications } from './notification-availability';
export type {
  LessonScope,
  LessonScopeClassDto,
  LessonScopeMode,
  MyLessonNotificationsDto,
  UpdateLessonScopeInput,
} from './lesson-notifications';
export {
  LESSON_SCOPE_CLASS_IDS_MAX,
  LESSON_SCOPE_MODES,
  LESSON_SCOPED_KINDS,
  effectiveReminderMinutes,
  hasLessonScopedKinds,
  isLessonInScope,
} from './lesson-notifications';
export type { LessonPrefsStatsDto } from './lesson-prefs-stats';
export type {
  ReminderChange,
  ReminderLeadMinutes,
  ReminderSyncPatch,
  ReminderSyncSnapshot,
} from './reminder-sync';
export {
  REMINDER_SYNC_LEAD_CHOICES,
  REMINDER_SYNC_MAX_BODY_BYTES,
  REMINDER_SYNC_MAX_CHANGES,
  REMINDER_SYNC_VERSION,
} from './reminder-sync';
export type { NotificationDto, ListInboxQuery, InboxPageDto } from './inbox';
export { INBOX_ITEM_NOT_FOUND_MESSAGE } from './inbox';
export type {
  ApiRouteKey,
  ApiRouteParams,
  ApiRouteQuery,
  ApiRouteBody,
  ApiRouteResponse,
} from './api-routes';
export {
  API_ROUTE_METHODS,
  API_ROUTE_KEYS,
  splitApiRouteKey,
  fillApiRoutePath,
} from './api-routes';
export type {
  GradingCommentPresetDto,
  CreateGradingCommentPresetInput,
  UpdateGradingCommentPresetInput,
  ListGradingCommentPresetsQuery,
} from './grading-comment-preset';
export {
  GRADING_COMMENT_PRESET_LIMITS,
  GRADING_COMMENT_PRESET_NOT_FOUND_MESSAGE,
} from './grading-comment-preset';
export type {
  MaterialKind,
  MaterialAccess,
  MaterialDto,
  CreateMaterialInput,
  UpdateMaterialInput,
  ListMaterialsQuery,
  MyMaterialDto,
  ListMyMaterialsQuery,
} from './materials';
export {
  MATERIAL_KINDS,
  MATERIAL_KIND_LABELS,
  MATERIAL_ACCESS_LEVELS,
  MATERIAL_ACCESS_LABELS,
  MATERIAL_LIMITS,
  MATERIAL_MAX_CLASS_IDS,
  MATERIAL_MAX_LESSON_IDS,
  MATERIAL_NOT_FOUND_MESSAGE,
  NULLABLE_MATERIAL_FIELDS,
  MATERIALS_LIMIT_DEFAULT,
  MY_MATERIALS_LIMIT_DEFAULT,
  MY_MATERIALS_LIMIT_MAX,
} from './materials';
export type {
  PaymentStatus,
  PaymentDto,
  MyPaymentDto,
  MyPaymentsPageDto,
  MyPaymentReminderDto,
  SetPaymentReminderDayInput,
  PaymentsPageDto,
  ListPaymentsQuery,
  ConfirmPaymentInput,
} from './payments';
export {
  MONTH_KEY_RE,
  isMonthKey,
  formatMonthRu,
  formatMonthNameRu,
  shiftMonth,
} from './month-key';
export {
  PAYMENT_STATUSES,
  PAYMENT_TELEGRAM_START_PREFIX,
  formatAmountIls,
  PAYMENT_SCREENSHOT_TTL_AFTER_CONFIRM_DAYS,
  PAYMENT_SCREENSHOT_TTL_UNCONFIRMED_DAYS,
  PAYMENT_LIMITS,
  PAYMENT_REMINDER_DISABLED_MESSAGE,
  PAYMENT_MONTH_INVALID_MESSAGE,
  PAYMENT_STUDENT_NOT_FOUND_MESSAGE,
  PAYMENT_STAFF_NOT_ELIGIBLE_MESSAGE,
  PAYMENT_NOTHING_TO_REVOKE_MESSAGE,
} from './payments';
export type { PaymentScreenshotKind } from './payment-screenshot';
export {
  PAYMENT_SCREENSHOT_KINDS,
  PAYMENT_SCREENSHOT_NOT_FOUND_MESSAGE,
  PAYMENT_SCREENSHOT_IN_TELEGRAM_MESSAGE,
} from './payment-screenshot';
export type {
  SubscribePushInput,
  UnsubscribePushInput,
  PushSubscriptionDto,
  PushPublicKeyDto,
} from './push';
export {
  PUSH_SUBSCRIPTION_LIMITS,
  PUSH_SUBSCRIPTION_KEY_RE,
  PUSH_NOT_AVAILABLE_MESSAGE,
} from './push';
export { videoEmbedUrl } from './video-embed';
export type {
  AppErrorSource,
  AppErrorKind,
  ListAppErrorsQuery,
  AppErrorDto,
  AppErrorListDto,
} from './app-errors';
export {
  APP_ERROR_SOURCES,
  APP_ERROR_KINDS,
  APP_ERROR_KIND_LABELS,
  APP_ERROR_LIMITS,
  APP_ERRORS_SCREEN_PATH,
} from './app-errors';
export type { AnalyticsConfigDto } from './analytics';
export { POSTHOG_HOST } from './analytics';
export type {
  ExportRecord,
  ExportValue,
  UserDataExportDto,
  UserDataExportReferenceDto,
  UserDataExportSectionDto,
} from './user-export';
export type {
  SchoolEventDto,
  CreateSchoolEventInput,
  UpdateSchoolEventInput,
  ListSchoolEventsQuery,
} from './school-events';
export {
  SCHOOL_EVENT_LIMITS,
  MY_SCHOOL_EVENTS_LIMIT,
  SCHOOL_EVENT_NOT_FOUND_MESSAGE,
  SCHOOL_EVENT_ENDS_BEFORE_START_MESSAGE,
} from './school-events';
