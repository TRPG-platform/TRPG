import { useEffect, useRef, useState, type CSSProperties } from 'react';
import SceneAccessMenu from './SceneAccessMenu';
import { MAX_VISIBLE_MAP_SCENES } from './sceneScroll';
import './SceneScroll.css';
import './SceneSwitchGrid.css';

export interface SceneSwitchScene {
  id: string;
  name: string;
  imageUrl: string;
}

interface SceneSwitchGridProps {
  scenes: readonly SceneSwitchScene[];
  players: readonly { id: string; name: string }[];
  /** 每位玩家目前所在場景的 id */
  playerScenes: Record<string, string | null>;
  /** 每位玩家可以去的場景 id */
  openScenes: Record<string, readonly string[]>;
  currentSceneId: string | null;
  isDisabled: boolean;
  colors: Record<string, { color: string }>;
  onView: (sceneId: string) => void;
  onChangeAccess: (sceneId: string, playerIds: string[], isOpen: boolean) => void;
}

/** GM 的背景分頁：點縮圖查看場景，並在縮圖旁的選單勾選誰可以去 */
export default function SceneSwitchGrid({
  scenes,
  players,
  playerScenes,
  openScenes,
  currentSceneId,
  isDisabled,
  colors,
  onView,
  onChangeAccess,
}: SceneSwitchGridProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const openScene = scenes.find((scene) => scene.id === openId);

  // 點別處或按 Esc 關閉選單
  useEffect(() => {
    if (!openId) return;
    function close(event: PointerEvent | KeyboardEvent) {
      if (
        event instanceof KeyboardEvent
          ? event.key === 'Escape'
          : !gridRef.current?.contains(event.target as Node)
      ) {
        setOpenId(null);
      }
    }
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [openId]);

  return (
    <div ref={gridRef} className="scene-scroll scene-switch__area">
      <div
        className="game-room__asset-grid scene-switch__grid scene-scroll__list scene-scroll__list--two-rows"
        data-scroll={scenes.length > MAX_VISIBLE_MAP_SCENES}
        onScroll={() => setOpenId(null)}
      >
        {scenes.map((scene) => (
          <button
            key={scene.id}
            type="button"
            className="scene-switch__thumb"
            data-scene={scene.id}
            aria-pressed={scene.id === currentSceneId}
            aria-expanded={scene.id === openId}
            aria-label={`${scene.name}，設定誰可以去`}
            onClick={() => {
              setOpenId(scene.id === openId ? null : scene.id);
              if (scene.id !== currentSceneId && !isDisabled) onView(scene.id);
            }}
          >
            <img src={scene.imageUrl} alt="" />
            <span
              className="scene-switch__where"
              style={{ '--scene-color': colors[scene.id]?.color ?? 'transparent' } as CSSProperties}
            >
              {scene.name}
            </span>
          </button>
        ))}
      </div>
      {openScene && (
        <SceneAccessMenu
          key={openScene.id}
          scene={openScene}
          players={players.map((player) => ({
            ...player,
            isHere: playerScenes[player.id] === openScene.id,
            isOpen: openScenes[player.id]?.includes(openScene.id) ?? false,
          }))}
          isDisabled={isDisabled}
          onChangeAccess={(playerIds, isOpen) => onChangeAccess(openScene.id, playerIds, isOpen)}
        />
      )}
    </div>
  );
}
