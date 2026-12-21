// Порт «бот сообщает учителю итог загрузки записи» (ADR-0210). Шаг тика живёт в
// `lessons/`, а Telegram — в `telegram/` (импорт SDK мессенджера только там): шаг знает
// интерфейс, реализацию подставляет SchedulerModule по токену. Тот же приём, что
// TEACHER_NOTIFIER (deliveries/teacher-notifier.ts).

/** Кого и о каком занятии извещаем. `label` — «Тайцзи, вт 19:00» (recording-upload-label.ts). */
export interface RecordingUploadNoticeTarget {
  userId: string;
  lessonId: string;
  label: string;
}

export interface RecordingUploadNotifier {
  /** Есть ли у человека личный чат с ботом и включён ли вид «Напоминание про запись».
   * Нет — шаг молчит и не помечает загрузку: подключит бота позже, ему ещё скажут. */
  hasChat(userId: string): Promise<boolean>;
  /** Запись встала в занятие. `startsInFuture` — занятие ещё не началось: ученики
   * увидят запись только после начала. `true` — сообщение доставлено. */
  notifyReady(
    target: RecordingUploadNoticeTarget,
    startsInFuture: boolean,
  ): Promise<boolean>;
  /** Загрузка стоит без новых частей. `percent` — сколько частей уже принято. */
  notifyStalled(target: RecordingUploadNoticeTarget, percent: number): Promise<boolean>;
}

export const RECORDING_UPLOAD_NOTIFIER = Symbol('RECORDING_UPLOAD_NOTIFIER');
