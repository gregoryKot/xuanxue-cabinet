// Все вопросы экзамена списком в порядке сервера: трудные сначала. Показываем
// первые QUESTIONS_COLLAPSED_COUNT, остальные — по кнопке. Вопрос с малым
// числом ответов помечен, а не спрятан (formatQuestionStat).
import { useState } from 'react';
import type { ExamStatsQuestionDto } from '@xuanxue/shared';
import { Button } from '../../components/Button';
import { RichText } from '../../components/RichText';
import { oneCardListStyle } from '../../components/listCardStyles';
import {
  formatQuestionPrompt,
  formatQuestionStat,
  formatReasonLine,
  formatTrapLine,
  formatVideoLine,
  hasHiddenQuestions,
  visibleQuestions,
} from './examStatsQuestions';
import {
  statGroupStyle,
  statMutedStyle,
  statRowStyle,
  statSubheadingStyle,
} from './statRowStyles';

function QuestionRow({
  question,
  isLast,
}: {
  question: ExamStatsQuestionDto;
  isLast: boolean;
}) {
  const lines = [
    formatQuestionStat(question),
    formatTrapLine(question),
    formatReasonLine(question),
    formatVideoLine(question),
  ].filter((line): line is string => line !== null);
  return (
    <li style={statRowStyle(isLast)}>
      <div>{formatQuestionPrompt(question)}</div>
      {lines.map((line) => (
        <p key={line} style={statMutedStyle}>
          <RichText text={line} />
        </p>
      ))}
    </li>
  );
}

export function ExamStatsQuestions({ questions }: { questions: ExamStatsQuestionDto[] }) {
  const [showAll, setShowAll] = useState(false);
  if (questions.length === 0) return null;
  const shown = visibleQuestions(questions, showAll);
  return (
    <div style={statGroupStyle}>
      <h3 style={statSubheadingStyle}>{`Все вопросы · ${questions.length}`}</h3>
      <ul style={oneCardListStyle}>
        {shown.map((question, index) => (
          <QuestionRow
            key={question.itemId}
            question={question}
            isLast={index === shown.length - 1}
          />
        ))}
      </ul>
      {!showAll && hasHiddenQuestions(questions) && (
        <Button variant="secondary" onClick={() => setShowAll(true)}>
          {`Показать все ${questions.length}`}
        </Button>
      )}
    </div>
  );
}
