// Горизонтальная полоска доли: общая у «Автопроверки» и «Сданных работ по
// месяцам» (CLAUDE.md «Одна механика — один компонент»). Без библиотеки
// графиков — div с шириной в процентах; для вспомогательных технологий
// скрыта, число уже есть в строке над ней.
const barTrackStyle = {
  marginTop: 6,
  height: 6,
  borderRadius: 3,
  background: 'var(--panel)',
} as const;

export function ExamStatsBar({ percent }: { percent: number }) {
  return (
    <div aria-hidden="true" style={barTrackStyle}>
      <div
        style={{
          width: `${percent}%`,
          height: '100%',
          borderRadius: 3,
          background: 'var(--terracotta)',
        }}
      />
    </div>
  );
}
