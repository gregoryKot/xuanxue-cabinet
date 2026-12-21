// Светлый «пульт» под видео: скорость и зеркало (ADR-0208, шаг 14). Лежит вне
// тёмной сцены, чтобы не закрывать фигуру учителя и не прятаться вместе с
// панелью кнопок. Грузится отдельным чанком (ChromeSlot.tsx, TraySlot).
// Скринридеру новая скорость доходит одним путём — сменой имени самой кнопки;
// отдельной живой области для скорости нет, иначе читалось бы дважды.
import { useState } from 'react';
import { formatRate } from './playerPrefs';
import { usePlayerPrefs } from './usePlayerPrefs';

const SPEED_PREFIX = 'Скорость';
const MIRROR_LABEL = 'Зеркало';
export const MIRROR_HINT = 'Повторяйте за учителем, как за отражением';

export default function PlayerTray() {
  const prefs = usePlayerPrefs();
  // Подсказка — один раз за всю жизнь устройства: показываем в тот же заход, в
  // который зеркало включили впервые, и убираем вместе с ним.
  const [isHintShown, setHintShown] = useState(false);

  function toggleMirror(): void {
    setHintShown(!prefs.isMirrored && !prefs.hasSeenMirrorHint);
    prefs.setMirrored(!prefs.isMirrored);
  }

  return (
    <div className="xuanxue-player-tray">
      <button type="button" className="xuanxue-player-pill" onClick={prefs.cycleRate}>
        {SPEED_PREFIX} {formatRate(prefs.rate)}
      </button>
      <button
        type="button"
        className="xuanxue-player-pill"
        aria-pressed={prefs.isMirrored}
        onClick={toggleMirror}
      >
        {MIRROR_LABEL}
      </button>
      {isHintShown && prefs.isMirrored && (
        <p className="xuanxue-player-tray-hint" role="status">
          {MIRROR_HINT}
        </p>
      )}
    </div>
  );
}
