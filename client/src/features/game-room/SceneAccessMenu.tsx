import { useLayoutEffect, useRef, useState } from 'react';

interface SceneAccessMenuProps {
  scene: { id: string; name: string };
  players: readonly { id: string; name: string; isHere: boolean; isOpen: boolean }[];
  isDisabled: boolean;
  onChangeAccess: (playerIds: string[], isOpen: boolean) => void;
}

/** 勾選誰可以去這個場景；貼在點到的縮圖旁邊 */
export default function SceneAccessMenu({
  scene,
  players,
  isDisabled,
  onChangeAccess,
}: SceneAccessMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState({ top: 0, right: 0 });
  const away = players.filter((player) => !player.isHere);
  const openCount = away.filter((player) => player.isOpen).length;
  const isAllOpen = openCount === away.length;

  // 貼在縮圖左邊、頂端對齊；往下放不下時改成底部對齊
  useLayoutEffect(() => {
    const menu = menuRef.current;
    const area = menu?.parentElement;
    const thumb = area?.querySelector<HTMLElement>(`[data-scene="${scene.id}"]`);
    if (!menu || !area || !thumb) return;
    const areaRect = area.getBoundingClientRect();
    const rect = thumb.getBoundingClientRect();
    const isTooLow = rect.top + menu.offsetHeight > window.innerHeight - 8;
    setPlace({
      top: (isTooLow ? rect.bottom - menu.offsetHeight : rect.top) - areaRect.top,
      right: areaRect.right - rect.left,
    });
  }, [scene.id, players.length]);

  return (
    <div ref={menuRef} className="scene-switch__menu" style={place}>
      <div className="scene-switch__menu-inner" role="group" aria-label={`誰可以去${scene.name}`}>
        <strong className="scene-switch__title">誰可以去「{scene.name}」？</strong>
        <label className="scene-switch__all">
          <input
            type="checkbox"
            checked={isAllOpen}
            disabled={isDisabled || away.length === 0}
            ref={(input) => {
              if (input) input.indeterminate = openCount > 0 && !isAllOpen;
            }}
            onChange={(event) =>
              onChangeAccess(
                away.map((player) => player.id),
                event.target.checked,
              )
            }
          />
          全部玩家
        </label>
        <div className="scene-switch__list">
          {players.map((player) => (
            <label key={player.id} className={player.isHere ? 'scene-switch__here' : undefined}>
              <input
                type="checkbox"
                data-player={player.id}
                checked={player.isHere || player.isOpen}
                disabled={isDisabled || player.isHere}
                onChange={(event) => onChangeAccess([player.id], event.target.checked)}
              />
              {player.name}
              <small
                className={player.isHere ? undefined : 'scene-switch__ghost'}
                aria-hidden={!player.isHere}
              >
                在這裡
              </small>
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
