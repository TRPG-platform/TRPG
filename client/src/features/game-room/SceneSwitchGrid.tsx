import SceneSwitchCard, { type SceneSwitchScene } from './SceneSwitchCard';
import './SceneSwitchGrid.css';

interface SceneSwitchGridProps {
  scenes: readonly SceneSwitchScene[];
  players: readonly { id: string; name: string }[];
  playerScenes: Record<string, string | null>;
  currentSceneId: string | null;
  isDisabled: boolean;
  colors: Record<string, { color: string }>;
  onSwitch: (sceneId: string, playerIds: string[]) => void;
}

/** GM 的背景分頁：每張縮圖都能選擇要移到這個場景的玩家 */
export default function SceneSwitchGrid({
  scenes, players, playerScenes, currentSceneId, isDisabled, colors, onSwitch,
}: SceneSwitchGridProps) {
  return (
    <div className="game-room__asset-grid scene-switch__grid">
      {scenes.map((scene) => (
        <SceneSwitchCard
          key={scene.id}
          scene={scene}
          players={players}
          playerScenes={playerScenes}
          isCurrent={scene.id === currentSceneId}
          isDisabled={isDisabled}
          color={colors[scene.id]?.color}
          onSwitch={onSwitch}
        />
      ))}
    </div>
  );
}
