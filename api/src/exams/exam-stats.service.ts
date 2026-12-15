// Доступ к данным для статистики экзамена (`GET /exams/:id/stats`, ADR-0202).
// Не агрегация Mongo: `blocks`/`answers` зашифрованы (см. шапку
// exam-item-stats.service.ts), поэтому один `find` по `examId` (индекс
// `examId+userId+attemptNo`) и один проход курсором по расшифрованным попыткам
// в памяти; в памяти копятся лёгкие метаданные попыток и накопители вопросов,
// сами снимки с ответами не держатся. «Верно» — по снимку попытки тем же
// накопителем, что у статистики вопроса (ADR-0022): правка вопроса после сдачи
// долю не меняет.
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, Types } from 'mongoose';
import type { ExamAttemptStatus, ExamStatsDto, GradingOutcome } from '@xuanxue/shared';
import { AnswerVideoStatsService } from '../answer-videos/answer-video-stats.service';
import {
  ATTEMPT_STATS_CURSOR_OPTIONS,
  decryptAttemptStatsRowOrNull,
  type AttemptStatsRow,
} from './exam-attempt-stats-row';
import { ExamAttemptRecord } from './exam-attempt.schema';
import { ExamGradingRecord } from './exam-grading.schema';
import {
  accumulateAttemptStats,
  type ItemStatsAccumulator,
} from './exam-item-stats-accumulate';
import { scoreAttemptAutoCheck, type AttemptAutoScore } from './exam-stats-auto-check';
import { ExamItemRecord } from './exam-item.schema';
import { findExamItemsByIds } from './exam-items-by-ids';
import {
  computeExamStats,
  type ExamStatsAttempt,
  type ExamStatsGrading,
} from './exam-stats';
import { ExamsService } from './exams.service';

const ATTEMPT_FIELDS =
  'userId attemptNo status startedAt submittedAt expired blocks answers';
const GRADING_FIELDS = 'attemptId outcome gradedAt';

interface ExamStatsRow extends AttemptStatsRow {
  userId: Types.ObjectId;
  attemptNo: number;
  status: ExamAttemptStatus;
  startedAt: Date;
  submittedAt?: Date;
  expired?: boolean;
}

interface GradingRow {
  attemptId: Types.ObjectId;
  outcome: GradingOutcome;
  gradedAt: Date;
}

@Injectable()
export class ExamStatsService {
  constructor(
    @InjectModel(ExamAttemptRecord.name)
    private readonly attemptModel: Model<ExamAttemptRecord>,
    @InjectModel(ExamGradingRecord.name)
    private readonly gradingModel: Model<ExamGradingRecord>,
    @InjectModel(ExamItemRecord.name) private readonly itemModel: Model<ExamItemRecord>,
    private readonly examsService: ExamsService,
    private readonly answerVideoStats: AnswerVideoStatsService,
  ) {}

  /** 404 у несуществующего, удалённого и кривого id — как у остальных ручек
   * формы (ExamsService.getById). */
  async getStats(examId: string): Promise<ExamStatsDto> {
    const exam = await this.examsService.getById(examId);
    const { attempts, accByItem, autoScores } = await this.loadAttempts(exam.id);
    const gradings = await this.loadGradings(exam.id);
    // Вопрос из снимка мог исчезнуть из банка совсем — такой в статистику не идёт.
    const items = await findExamItemsByIds(this.itemModel, [...accByItem.keys()], true, {
      skipMissing: true,
    });
    const submittedIds = attempts
      .filter((a) => a.status !== 'in_progress')
      .map((a) => a.id);
    const videoByItem = await this.answerVideoStats.countReadyByItem(submittedIds);
    return computeExamStats({
      examId: exam.id,
      attempts,
      gradings,
      accByItem,
      items,
      videoByItem,
      autoScores,
    });
  }

  private async loadAttempts(examId: string): Promise<{
    attempts: ExamStatsAttempt[];
    accByItem: Map<string, ItemStatsAccumulator>;
    autoScores: AttemptAutoScore[];
  }> {
    const attempts: ExamStatsAttempt[] = [];
    const accByItem = new Map<string, ItemStatsAccumulator>();
    const autoScores: AttemptAutoScore[] = [];
    const cursor = this.attemptModel
      .find({ examId })
      .select(ATTEMPT_FIELDS)
      .lean<ExamStatsRow[]>()
      .cursor({ ...ATTEMPT_STATS_CURSOR_OPTIONS });
    for await (const row of cursor) {
      attempts.push({
        id: row._id.toString(),
        userId: row.userId.toString(),
        attemptNo: row.attemptNo,
        status: row.status,
        startedAt: row.startedAt,
        ...(row.submittedAt ? { submittedAt: row.submittedAt } : {}),
        expired: row.expired === true,
      });
      // Работа «в процессе» в вопросах не в счёт (как у статистики вопроса).
      if (row.status === 'in_progress') continue;
      const input = decryptAttemptStatsRowOrNull(row);
      if (!input) continue;
      accumulateAttemptStats([input], accByItem);
      const score = scoreAttemptAutoCheck(input);
      if (score) autoScores.push(score);
    }
    return { attempts, accByItem, autoScores };
  }

  private async loadGradings(examId: string): Promise<ExamStatsGrading[]> {
    const rows = await this.gradingModel
      .find({ examId })
      .select(GRADING_FIELDS)
      .lean<GradingRow[]>();
    return rows.map((row) => ({
      attemptId: row.attemptId.toString(),
      outcome: row.outcome,
      gradedAt: row.gradedAt,
    }));
  }
}
