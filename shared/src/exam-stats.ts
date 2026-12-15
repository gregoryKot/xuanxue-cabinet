// Статистика одного экзамена (`GET /exams/:id/stats`, ADR-0202) — раздел
// «Статистика» на странице экзамена, только штату школы. Оценка в школе
// качественная (`passed`/`failed`/`needs_work`, ADR-0038), поэтому здесь
// доли, медианы и счётчики, а не «средний балл». Только агрегаты: ни имён,
// ни отдельных ответов учеников (SECURITY.md, PII — минимум).
//
// «Верно» у вопроса — по снимку попытки (ADR-0022), тем же накопителем, что
// у статистики одного вопроса (exam-item-stats-accumulate.ts). Поле без
// данных отсутствует, а не равно 0: показанный «0%» или «0 минут» читался бы
// как факт, хотя считать было не из чего (docs/adr/0025).
import type { ExamItemKind } from './exam-items';
import type { GradingOutcome } from './exam-grading';

/** Потолок строк вопросов в ответе (CLAUDE.md «API»: списки — с лимитом). */
export const EXAM_STATS_QUESTIONS_LIMIT = 200;
/** Сколько последних месяцев с работами отдаёт динамика. */
export const EXAM_STATS_MONTHS_LIMIT = 12;
/** Меньше ответов — экран помечает вопрос «мало ответов»: на двух ответах
 * «50%» — случайность, а не трудность вопроса. */
export const EXAM_STATS_MIN_ANSWERS = 3;

/** Нижние границы корзин «доля верных» (проценты), от лучшей вниз: 100 — ровно
 * 100%; 75 — от 75 до <100; 50 — 50..<75; 25 — 25..<50; 0 — меньше 25. */
export const EXAM_STATS_SCORE_BUCKETS = [100, 75, 50, 25, 0] as const;

export type ExamStatsOutcomeCounts = Record<GradingOutcome, number>;

/** «Ловушка» — неверный вариант, который выбирали чаще других неверных. */
export interface ExamStatsTrapDto {
  text: string;
  chosenCount: number;
  imageId?: string;
}

export interface ExamStatsQuestionDto {
  itemId: string;
  kind: ExamItemKind;
  /** Формулировка из сегодняшней редакции вопроса банка. */
  prompt: string;
  /** В скольких сданных работах этого экзамена встретился вопрос. */
  askedCount: number;
  /** Доля полностью верных (0..1) — только у вопроса с вариантами и askedCount > 0. */
  correctRate?: number;
  /** Нет, если неверные варианты никто не выбирал. */
  trap?: ExamStatsTrapDto;
  /** Объяснили выбор / выбрали вариант — только у вопроса с `askReason` (ADR-0146). */
  reasonCount?: number;
  reasonAnsweredCount?: number;
  /** Загруженных видео-ответов (`ready`) на этот вопрос в работах экзамена. */
  videoAnswerCount: number;
}

export interface ExamStatsMonthDto {
  /** `YYYY-MM` в поясе школы (SCHOOL_TZ). */
  month: string;
  submittedCount: number;
}

/** Автопроверка сданных работ: сколько вопросов с вариантами в работе отвечено
 * полностью верно. Это доля верных автопроверкой по ответам учеников, а не
 * оценка и не балл: оценка учителя остаётся качественной (ADR-0038) —
 * решение владельца 2026-12-15. */
export interface ExamStatsAutoCheckDto {
  /** Сданных работ, где есть вопросы с вариантами. */
  worksCount: number;
  /** Из них все вопросы с вариантами отвечены верно. */
  perfectCount: number;
  /** Медиана доли верных по работам, целые проценты. */
  medianCorrectPercent: number;
  /** Работы по доле верных: от 100% вниз; `fromPercent` — нижняя граница корзины. */
  buckets: { fromPercent: number; count: number }[];
}

export interface ExamStatsDto {
  examId: string;
  /** Учеников, начавших хоть одну попытку. 0 — экзамен ещё никто не открывал. */
  startedStudents: number;
  /** Учеников, у которых есть сданная работа (`submitted`/`graded`). */
  submittedStudents: number;
  /** Учеников, у которых хоть одна работа оценена «сдан». */
  passedStudents: number;
  attempts: {
    inProgress: number;
    /** Сданы и ждут проверки (`submitted`). */
    awaitingReview: number;
    graded: number;
    /** Закрыты временем, а не кнопкой «Сдать» (`expired`), среди сданных. */
    expired: number;
  };
  /** Итоги проверки по оценённым работам. */
  outcomes: ExamStatsOutcomeCounts;
  retakes: {
    /** Учеников с двумя и более сданными работами. */
    students: number;
    /** Итог последней оценённой работы у пересдававших. */
    lastOutcomes: ExamStatsOutcomeCounts;
  };
  /** Медиана от старта до сдачи кнопкой, минуты; работы, закрытые временем, не в счёт. */
  medianSolveMinutes?: number;
  solveSampleSize: number;
  /** Медиана от сдачи до оценки учителя (`gradedAt`), часы. */
  medianReviewHours?: number;
  reviewSampleSize: number;
  /** Видео-ответов (`ready`) во всех работах экзамена. */
  videoAnswerCount: number;
  /** Нет ключа, если сданных работ с вопросами с вариантами нет (ADR-0025). */
  autoCheck?: ExamStatsAutoCheckDto;
  /** Вопросы, трудные сначала (correctRate по возрастанию, без доли — в конце). */
  questions: ExamStatsQuestionDto[];
  /** Сданные работы по месяцам, старые сначала; только месяцы, где работы были. */
  months: ExamStatsMonthDto[];
}
