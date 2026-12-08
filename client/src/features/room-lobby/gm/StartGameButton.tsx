import LobbyIcon from '../components/LobbyIcon';
import '../pl/ReadyButton.css';

// GM 的主按鈕，放在底部狀態列，和 PL 的「玩家未準備」同位置、同大小（共用 ReadyButton.css）。
// 三個階段：請先選擇劇本（停用）→ 等待所有玩家準備（停用）→ 開始跑團，提示都寫在按鈕上。

interface StartGameButtonProps {
  hasScript: boolean;
  canStart: boolean;
  isStarted: boolean;
  onStart: () => void;
}

export default function StartGameButton({
  hasScript,
  canStart,
  isStarted,
  onStart,
}: StartGameButtonProps) {
  // 提示只寫在按鈕上（和 PL 的準備按鈕一樣），底部狀態列高度固定；
  // 人數和狀態已經寫在狀態列左邊（已準備 X / Y 位玩家 ・ 等待…）
  let label = '開始跑團';
  if (isStarted) label = '跑團已開始';
  else if (!hasScript) label = '請先選擇劇本';
  else if (!canStart) label = '等待所有玩家準備';
  const isEnabled = hasScript && canStart && !isStarted;

  return (
    <div className="ready-button-wrap">
      <button
        type="button"
        className="ready-button start-game-button"
        disabled={!isEnabled}
        onClick={onStart}
      >
        {isEnabled && <LobbyIcon name="play" size={18} />}
        {label}
      </button>
    </div>
  );
}
