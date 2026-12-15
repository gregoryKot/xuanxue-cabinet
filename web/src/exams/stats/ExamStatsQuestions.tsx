// «Самые трудные» и «Самые лёгкие» вопросы экзамена (по доле верных). Блок
// не рисуется, когда подходящих вопросов меньше двух (pickQuestions).
import type { ExamStatsQuestionDto } from '@xuanxue/shared';
import { RichText } from '../../components/RichText';
import { oneCardListStyle } from '../../components/listCardStyles';
import {
  formatQuestionPrompt,
  formatQuestionRate,
  formatTrapLine,
  pickQuestions,
  type ExamStatsQuestionPick,
} from './examStatsQuestions';
import {
  statGroupStyle,
  statMutedStyle,
  statRowStyle,
  statSubheadingStyle,
} from './statRowStyles';

const HARD_TITLE = 'Самые трудные вопросы';
const EASY_TITLE = 'Самые лёгкие вопросы';

function QuestionGroup({
  title,
  questions,
}: {
  title: string;
  questions: ExamStatsQuestionPick['hard'];
}) {
  if (questions.length === 0) return null;
  return (
    <div style={statGroupStyle}>
      <h3 style={statSubheadingStyle}>{title}</h3>
      <ul style={oneCardListStyle}>
        {questions.map((question, index) => {
          const trapLine = formatTrapLine(question);
          return (
            <li
              key={question.itemId}
              style={statRowStyle(index === questions.length - 1)}
            >
              <div>{formatQuestionPrompt(question)}</div>
              <p style={statMutedStyle}>
                <RichText text={formatQuestionRate(question)} />
              </p>
              {trapLine && (
                <p style={statMutedStyle}>
                  <RichText text={trapLine} />
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function ExamStatsQuestions({ questions }: { questions: ExamStatsQuestionDto[] }) {
  const pick = pickQuestions(questions);
  if (!pick) return null;
  return (
    <>
      <QuestionGroup title={HARD_TITLE} questions={pick.hard} />
      <QuestionGroup title={EASY_TITLE} questions={pick.easy} />
    </>
  );
}
