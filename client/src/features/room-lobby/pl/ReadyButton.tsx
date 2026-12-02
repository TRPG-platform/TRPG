import './ReadyButton.css';

// PL 的準備按鈕（room-lobby「Ready state」，設計稿 p1_x_17_Button.png）：
// 「玩家未準備」和「✓ 準備完成」切換。GM 還沒選劇本、或自己還沒選角色時停用。

interface ReadyButtonProps {
  isReady: boolean;
  hasCharacter: boolean;
  /** GM 已經選了劇本。 */
  hasScript: boolean;
  onToggle: () => void;
}

export default function ReadyButton({
  isReady,
  hasCharacter,
  hasScript,
  onToggle,
}: ReadyButtonProps) {
  let hint = '';
  if (!hasScript) hint = '等待 GM 選擇劇本';
  else if (!hasCharacter) hint = '請先選擇角色';
  return (
    <div className="ready-button-wrap">
      <button
        type="button"
        className={`ready-button${isReady ? ' ready-button--ready' : ''}`}
        aria-pressed={isReady}
        aria-describedby={hint ? 'ready-button-hint' : undefined}
        disabled={hint !== ''}
        onClick={onToggle}
      >
        {isReady ? '✓ 準備完成' : '玩家未準備'}
      </button>
      {hint && (
        <p id="ready-button-hint" className="ready-button__hint">
          {hint}
        </p>
      )}
    </div>
  );
}
