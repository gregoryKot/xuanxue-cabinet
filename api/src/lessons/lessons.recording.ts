// Подготовка добавляемой записи занятия — чистая логика, юнит-тест без Mongo
// (CLAUDE.md «Тесты»).
import type { DateTime } from 'luxon';
import type { UpdateQuery } from 'mongoose';
import { LESSON_LIMITS, type AddRecordingInput, type Recording } from '@xuanxue/shared';
import { cabinetFileOnlyId } from '../broadcasts/recording-key';
import { InvalidInputError } from '../common/errors';
import type { StoredRecording } from './lesson-recording.subdoc';
import type { LessonRecord } from './lesson.schema';

const NO_RECORDING_SOURCE =
  'Добавьте ссылку на запись, загрузите файл или отправьте видео боту';
const INVALID_RECORDING_URL =
  'Не получилось разобрать ссылку на запись. Проверьте, что это https-адрес, и пришлите ещё раз.';

/** Хотя бы одно из url/telegramFileId/videoId обязательно — иначе запись нечем
 * открыть: ни ссылки, ни файла у бота, ни файла в кабинете. */
export function assertHasRecordingSource(input: AddRecordingInput): void {
  const { url, telegramFileId, videoId } = input;
  if (url === undefined && telegramFileId === undefined && videoId === undefined) {
    throw new InvalidInputError(NO_RECORDING_SOURCE);
  }
}

/** Единственное место, где проверяется ссылка на запись (CLAUDE.md «Одна
 * механика — один компонент») — оба входа идут через `addRecording`
 * (LessonsService), у которого этот вызов один: DTO/HTTP уже провалидирован
 * class-validator'ом (`AddRecordingDto`), но бот шлёт `url` мимо DTO
 * (RecordingSource из текста сообщения) — без этой проверки его строка
 * дошла бы до базы и до поста рассылки без единой проверки формата. */
export function assertValidRecordingUrl(url: string | undefined): void {
  if (url === undefined) return;
  if (url.length > LESSON_LIMITS.url) throw new InvalidInputError(INVALID_RECORDING_URL);
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new InvalidInputError(INVALID_RECORDING_URL);
  }
  // `host === ''` — защита в глубину, не мёртвый код только теоретически:
  // WHATWG `URL` уже бросает на пустом host для https (special scheme), но
  // явная проверка не завязана на это поведение парсера остаться таким.
  if (parsed.protocol !== 'https:' || parsed.host === '') {
    throw new InvalidInputError(INVALID_RECORDING_URL);
  }
}

/** title по умолчанию — название класса (docs/PLAN.md §6: подстановка
 * `{название}` в шаблонах = `recordings.title`); класса не нашлось — пустая
 * строка, не ошибка: запись всё равно нужно сохранить. `autoPost: false` — запись
 * только-файлом встаёт без поста в каналы (ADR-0212). */
export function buildRecordingPush(
  input: AddRecordingInput,
  classTitle: string,
  autoPost = true,
): StoredRecording {
  const recording: Recording = {
    title: input.title ?? classTitle,
    url: input.url,
    telegramFileId: input.telegramFileId,
    videoId: input.videoId,
  };
  return autoPost && cabinetFileOnlyId(recording)
    ? { ...recording, autoPost }
    : recording;
}

/** Что записать занятию при добавлении записи: сама запись и момент, когда
 * она появилась впервые (`recordingReadyAt`, от него шаг тика «запись ученикам»
 * сообщает о ней, ADR-0162). `$min`, а не `$set`: поля нет — встаёт `now`, поле
 * есть — остаётся прежнее (раньше него `now` не бывает), так что вторая запись
 * момент не двигает. Одной командой с `$push`, а не отдельной записью: «только
 * если запись правда добавилась» и «только если момента ещё нет» решаются
 * в одном атомарном `updateOne` — повтор url/file_id (`$nor`) не добавляет ни
 * записи, ни момента. У занятия, где записи лежали до поля, момент встаёт с
 * первой новой записью: она и есть новое событие. */
export function buildRecordingAddCommand(
  recording: Recording,
  now: DateTime,
): UpdateQuery<LessonRecord> {
  return {
    $push: { recordings: recording },
    $min: { recordingReadyAt: now.toJSDate() },
  };
}

/** Условия для `$nor` в `updateOne` — повтор того же url/telegramFileId/videoId не
 * плодит вторую запись (CLAUDE.md «API»: повторяемое действие идемпотентно
 * по явному ключу, не по флагу в памяти). Поле, которого нет во входе, в
 * проверке не участвует; `assertHasRecordingSource` гарантирует, что хотя бы
 * одно условие тут будет — пустой `$nor` Mongo не принимает. */
export function buildRecordingDuplicateConditions(
  input: AddRecordingInput,
): Record<string, unknown>[] {
  const conditions: Record<string, unknown>[] = [];
  if (input.url !== undefined) conditions.push({ 'recordings.url': input.url });
  if (input.telegramFileId !== undefined) {
    conditions.push({ 'recordings.telegramFileId': input.telegramFileId });
  }
  if (input.videoId !== undefined) {
    conditions.push({ 'recordings.videoId': input.videoId });
  }
  return conditions;
}
