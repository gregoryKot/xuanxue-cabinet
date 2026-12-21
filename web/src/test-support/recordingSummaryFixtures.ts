// Числа запусков записей без единого запуска (ADR-0206) — общая часть заглушек ответа
// `GET /lessons/recording-summary` в тестах экранов и хуков.
export const NO_PLAYBACK = {
  plays: 0,
  playFailures: 0,
  firstFrameMsTotal: 0,
  firstFrameSamples: 0,
};

/** Чистая база: ни занятий, ни запусков, ни загрузок файлом. */
export const EMPTY_SUMMARY = {
  periodDays: 30,
  lessonsPast: 0,
  lessonsWithRecording: 0,
  playback: NO_PLAYBACK,
  uploads: { uploaded: 0, pending: 0 },
};
