// Общее для двух проходов по попыткам курсором: статистика вопроса банка
// (exam-item-stats.service.ts) и статистика экзамена (exam-stats.service.ts).
// Вынесено сюда, чтобы расшифровка строки и параметры курсора не жили в двух
// копиях (CLAUDE.md «Одна механика — один компонент», jscpd-храповик).
//
// Ревью #535: у драйвера общий `timeoutMS` (MONGO_OPERATION_TIMEOUT_MS, 20 с),
// а у курсора `timeoutMode` по умолчанию `cursorLifetime` — весь проход с
// расшифровкой обязан был бы уложиться в 20 с, и статистика падала бы по
// таймауту в день экзамена. `iteration` даёт бюджет на каждую порцию (getMore).
// `timeoutMode` без явного `timeoutMS` драйвер отвергает — оба стоят на запросе.
import type { Types } from 'mongoose';
import { MONGO_OPERATION_TIMEOUT_MS } from '../database/mongoose-options';
import { decryptRecord } from '../utils/encryption';
import { logBrokenAttempt } from './exam-attempt-decrypt-safe';
import { EXAM_ATTEMPT_ENCRYPT_SCHEMA } from './exam-attempt.schema';
import type { AttemptStatsInput } from './exam-item-stats-accumulate';

// Размер одной порции драйвера, не окно выборки: проход идёт по всем сданным
// попыткам (статистика за всё время, усечённая выборка молча врала бы).
const ATTEMPT_STATS_BATCH_SIZE = 100;
/** Параметры курсора целиком; что они доходят до драйвера, сверяет спек. */
export const ATTEMPT_STATS_CURSOR_OPTIONS = {
  batchSize: ATTEMPT_STATS_BATCH_SIZE,
  timeoutMS: MONGO_OPERATION_TIMEOUT_MS,
  timeoutMode: 'iteration',
} as const;

/** Строка попытки в проекции с `blocks`/`answers`: оба поля ещё зашифрованная
 * строка (encJson). Index-signature — требование `decryptRecord`, тот же
 * приём, что у ReferencingExamRow (exam-item-references.ts). */
export interface AttemptStatsRow {
  [key: string]: unknown;
  // Проекция `_id` не отключает: он нужен, чтобы назвать битую попытку в логе.
  _id: Types.ObjectId;
  blocks: string;
  answers: string;
}

/** Тот же разбор и та же проверка формы, что у decryptAttempt
 * (exam-attempt.mapper.ts), но для строки из двух полей — полный
 * `RawLeanExamAttempt` сюда не приходит. Битая попытка — пропуск с error-логом
 * (attemptId), не 500 на всю статистику (F55, аудит 2026-10-01; ревью #529). */
export function decryptAttemptStatsRowOrNull(
  row: AttemptStatsRow,
): AttemptStatsInput | null {
  try {
    const { blocks, answers } = decryptRecord(row, EXAM_ATTEMPT_ENCRYPT_SCHEMA);
    if (!Array.isArray(blocks) || !Array.isArray(answers)) {
      throw new Error('blocks/answers — не массив');
    }
    return {
      blocks: blocks as unknown as AttemptStatsInput['blocks'],
      answers: answers as unknown as AttemptStatsInput['answers'],
    };
  } catch (err) {
    logBrokenAttempt(row._id, err);
    return null;
  }
}
