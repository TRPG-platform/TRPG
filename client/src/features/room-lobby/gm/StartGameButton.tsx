import LobbyIcon from '../components/LobbyIcon';
import '../pl/ReadyButton.css';

// GM 的主按鈕，放在底部狀態列，和 PL 的「玩家未準備」同位置、同大小（共用 ReadyButton.css）。
// 三個階段：請先選擇劇本（停用）→ 等待所有玩家準備（停用）→ 開始跑團。

interface StartGameButtonProps {
  hasScript: boolean;
  canStart: boolean;
  isStarted: boolean;
  /** 還沒準備的玩家人數，用在提示文字。 */
  notReadyCount: number;
  onStart: () => void;
}

export default function StartGameButton({
  hasScript,
  canStart,
  isStarted,
  notReadyCount,
  onStart,
}: StartGameButtonProps) {
  let label = '開始跑團';
  let hint = '';
  if (isStarted) label = '跑團已開始';
  else if (!hasScript) {
    label = '請先選擇劇本';
    hint = '從左側劇本卡選擇劇本';
  } else if (!canStart) {
    label = '等待所有玩家準備';
    hint = notReadyCount > 0 ? `還有 ${notReadyCount} 位玩家未準備` : '至少需要一位玩家';
  }
  const isEnabled = hasScript && canStart && !isStarted;

  return (
    <div className="ready-button-wrap">
      <button
        type="button"
        className="ready-button start-game-button"
        aria-describedby={hint ? 'start-game-hint' : undefined}
        disabled={!isEnabled}
        onClick={onStart}
      >
        {isEnabled && <LobbyIcon name="play" size={18} />}
        {label}
      </button>
      {hint && (
        <p id="start-game-hint" className="ready-button__hint">
          {hint}
        </p>
      )}
    </div>
  );
}
