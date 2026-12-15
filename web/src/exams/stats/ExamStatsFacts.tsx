// Короткие факты раздела «Статистика» — по одному в строке, число с акцентом
// (ADR-0124). Строки приходят готовыми из examStatsText.ts.
import { RichText } from '../../components/RichText';
import { oneCardListStyle } from '../../components/listCardStyles';
import { statRowStyle } from './statRowStyles';

interface ExamStatsFactsProps {
  lines: string[];
}

export function ExamStatsFacts({ lines }: ExamStatsFactsProps) {
  if (lines.length === 0) return null;
  return (
    <ul style={oneCardListStyle}>
      {lines.map((line, index) => (
        <li key={line} style={statRowStyle(index === lines.length - 1)}>
          <RichText text={line} />
        </li>
      ))}
    </ul>
  );
}
