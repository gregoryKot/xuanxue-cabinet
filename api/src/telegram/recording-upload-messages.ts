// Тексты бота про итог загрузки записи (ADR-0210). Чистая логика, без Mongo и DI, по
// docs/VOICE.md: на «вы», с действием. Ссылка на занятие в кабинете — отдельной строкой
// текста, как у остальных сообщений бота (video-link-added-message.ts): без PUBLIC_URL
// строки нет, а не «undefined».
const SEEN_NOW = 'Ученики уже видят её в «Записях занятий».';
const SEEN_LATER = 'Ученики увидят её в «Записях занятий», когда занятие начнётся.';
const OPEN_LESSON = 'Открыть занятие:';

/** Запись встала в занятие. `startsInFuture` — «уже видят» было бы неправдой: архив
 * учеников берёт только начавшиеся занятия (как на экране, recordingReadyText.ts). */
export function recordingUploadedMessage(label: string, startsInFuture: boolean): string {
  return `Запись «${label}» загружена. ${startsInFuture ? SEEN_LATER : SEEN_NOW}`;
}

export function recordingStalledMessage(
  label: string,
  percent: number,
  lessonLink: string | undefined,
): string {
  const text =
    `Загрузка записи «${label}» остановилась на ${percent} %. ` +
    'Откройте занятие и выберите тот же файл — продолжим с этого места.';
  return lessonLink ? `${text}\n\n${OPEN_LESSON} ${lessonLink}` : text;
}

/** Адрес занятия в кабинете; `undefined` — адрес кабинета не задан. */
export function lessonCabinetLink(
  publicUrl: string | undefined,
  lessonId: string,
): string | undefined {
  return publicUrl ? `${publicUrl}/planning/${lessonId}` : undefined;
}
