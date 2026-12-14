import { useRef, useState, type CSSProperties } from 'react';

export interface SceneSwitchScene {
  id: string;
  name: string;
  imageUrl: string;
}

interface SceneSwitchCardProps {
  scene: SceneSwitchScene;
  players: readonly { id: string; name: string }[];
  /** 每位玩家目前所在場景的背景 id */
  playerScenes: Record<string, string | null>;
  isCurrent: boolean;
  isDisabled: boolean;
  /** 場景顏色（和玩家列表的圓點同色）；還在算的時候不傳 */
  color?: string;
  onSwitch: (sceneId: string, playerIds: string[]) => void;
}

const ROW_HEIGHT = 30;
const MENU_EXTRA = 100; // 全選、切換按鈕與留白

/** 一張背景縮圖：滑鼠移上去（或用鍵盤移到上面），左側出現選單，勾選要移到這個場景的玩家 */
export default function SceneSwitchCard({
  scene, players, playerScenes, isCurrent, isDisabled, color, onSwitch,
}: SceneSwitchCardProps) {
  // 預設都不勾，由 GM 自己選；滑鼠離開或切換後清空
  const [picked, setPicked] = useState<string[]>([]);
  // 靠近畫面底部、往下放不下時，選單改成往上展開
  const [isOpenUp, setIsOpenUp] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const movable = players.filter((player) => playerScenes[player.id] !== scene.id);
  const isAllPicked = movable.length > 0 && picked.length === movable.length;

  function placeMenu() {
    const rect = cardRef.current?.getBoundingClientRect();
    if (!rect) return;
    const menuHeight = players.length * ROW_HEIGHT + MENU_EXTRA;
    setIsOpenUp(rect.top + menuHeight > window.innerHeight - 16 && rect.bottom > menuHeight);
  }

  function toggle(id: string, isChecked: boolean) {
    setPicked((current) => (isChecked ? [...current, id] : current.filter((item) => item !== id)));
  }

  return (
    <div
      ref={cardRef}
      className="scene-switch__card"
      data-open-up={isOpenUp}
      onMouseEnter={placeMenu}
      onFocus={placeMenu}
      onMouseLeave={() => setPicked([])}
    >
      <button
        type="button"
        className="scene-switch__thumb"
        aria-pressed={isCurrent}
        aria-label={`${scene.name}，選擇要移到這個場景的玩家`}
        onClick={(event) => event.currentTarget.parentElement?.querySelector<HTMLInputElement>('.scene-switch__menu input:not(:disabled)')?.focus()}
      >
        <img src={scene.imageUrl} alt="" />
        <span className="scene-switch__where" style={{ '--scene-color': color ?? 'transparent' } as CSSProperties}>
          {scene.name}
        </span>
      </button>
      <div className="scene-switch__menu">
        <div className="scene-switch__menu-inner" role="group" aria-label={`開放「${scene.name}」給`}>
          <label className="scene-switch__all">
            <input
              type="checkbox"
              checked={isAllPicked}
              disabled={movable.length === 0}
              ref={(input) => {
                if (input) input.indeterminate = picked.length > 0 && !isAllPicked;
              }}
              onChange={(event) => setPicked(event.target.checked ? movable.map((player) => player.id) : [])}
            />
            全選
          </label>
          <div className="scene-switch__list">
            {players.map((player) => playerScenes[player.id] === scene.id ? (
              <label key={player.id} className="scene-switch__here">
                <input type="checkbox" checked disabled />
                {player.name}
                <small>已在此</small>
              </label>
            ) : (
              <label key={player.id}>
                <input
                  type="checkbox"
                  checked={picked.includes(player.id)}
                  onChange={(event) => toggle(player.id, event.target.checked)}
                />
                {player.name}
                {/* 預留「已在此」的寬度，讓每個場景的選單一樣寬 */}
                <small className="scene-switch__ghost" aria-hidden="true">已在此</small>
              </label>
            ))}
          </div>
          <button
            type="button"
            className="scene-switch__go"
            disabled={picked.length === 0 || isDisabled}
            onClick={(event) => {
              onSwitch(scene.id, picked);
              setPicked([]);
              event.currentTarget.blur();
            }}
          >
            切換
          </button>
        </div>
      </div>
    </div>
  );
}
