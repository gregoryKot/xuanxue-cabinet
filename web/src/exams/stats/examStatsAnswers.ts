// Видео-ответы и объяснения выбора в разделе «Статистика» экзамена. Отдельно
// от examStatsText.ts из-за потолка размера файла (CLAUDE.md «Храповики»).
import { pluralRu, type ExamStatsDto } from '@xuanxue/shared';

const ANSWER_GENITIVE = {
  one: 'ответа',
  few: 'ответов',
  many: 'ответов',
  other: 'ответа',
};

export function formatAnswerLines(stats: ExamStatsDto): string[] {
  const lines: string[] = [];
  if (stats.videoAnswerCount > 0) {
    lines.push(`Видео-ответов прислали: **${stats.videoAnswerCount}**`);
  }
  let given = 0;
  let chosen = 0;
  for (const question of stats.questions) {
    given += question.reasonCount ?? 0;
    chosen += question.reasonAnsweredCount ?? 0;
  }
  if (chosen > 0) {
    lines.push(
      `Объяснили выбор в **${given} из ${chosen}** ${pluralRu(chosen, ANSWER_GENITIVE)}`,
    );
  }
  return lines;
}
