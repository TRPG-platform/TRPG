interface SceneFullscreenToggleProps {
  isChecked: boolean;
  isDisabled?: boolean;
  onChange: (isChecked: boolean) => void;
}

/** 場景標題列最右邊的「場景全螢幕」，只有 GM 看得到；存在房間設定，全房間一起變 */
export default function SceneFullscreenToggle({ isChecked, isDisabled = false, onChange }: SceneFullscreenToggleProps) {
  return (
    <label className="game-room__scene-fullscreen" title="勾選後所有人的場景變寬，圖的上下會裁掉一點">
      <input
        type="checkbox"
        checked={isChecked}
        disabled={isDisabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      場景全螢幕
    </label>
  );
}
