import './ReadyButton.css';

// PL 的準備按鈕（room-lobby「Ready state」，設計稿 p1_x_17_Button.png）：
// 「玩家未準備」和「✓ 準備完成」切換；還沒選角色時按鈕寫「請先選擇角色」並停用。

interface ReadyButtonProps {
  isReady: boolean;
  hasCharacter: boolean;
  /** GM 已經選了劇本。 */
  hasScript: boolean;
  isDisconnected?: boolean;
  onToggle: () => void;
}

export default function ReadyButton({
  isReady,
  hasCharacter,
  hasScript,
  isDisconnected = false,
  onToggle,
}: ReadyButtonProps) {
  // 和 GM 的開始跑團按鈕一樣，提示直接寫在按鈕上：
  // 請先選擇角色（停用）→ 玩家未準備 → ✓ 準備完成。GM 還沒選劇本時（一般不會發生，PL 是用邀請連結進來的）停用。
  let label = isReady ? '✓ 準備完成' : '玩家未準備';
  if (!hasScript) label = '等待 GM 選擇劇本';
  else if (!hasCharacter) label = '請先選擇角色';
  if (isDisconnected) label = '重新連線中…';
  const isEnabled = hasScript && hasCharacter && !isDisconnected;

  return (
    <div className="ready-button-wrap">
      <button
        type="button"
        className={`ready-button${isReady ? ' ready-button--ready' : ''}`}
        aria-pressed={isEnabled ? isReady : undefined}
        disabled={!isEnabled}
        onClick={onToggle}
      >
        {label}
      </button>
    </div>
  );
}
