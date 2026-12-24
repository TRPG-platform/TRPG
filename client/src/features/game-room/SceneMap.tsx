import { useEffect, useRef, useState } from 'react';
import ConfirmDialog from '../../components/ConfirmDialog';
import type { OpenScene } from '../../data/roomScenes';
import { roomAssetUrl } from '../../data/roomScenes';
import { MAX_VISIBLE_MAP_SCENES } from './sceneScroll';
import './SceneMap.css';
import './SceneScroll.css';

interface SceneMapProps {
  roomCode: string;
  /** GM 開放給自己的場景，照開放的先後排 */
  scenes: readonly OpenScene[];
  currentSceneId: string | null;
  isDisabled: boolean;
  onGo: (sceneId: string) => Promise<void>;
}

/** 玩家的場景地圖：只列出可以去的場景，由玩家自己決定要不要去 */
export default function SceneMap({
  roomCode,
  scenes,
  currentSceneId,
  isDisabled,
  onGo,
}: SceneMapProps) {
  const [goingId, setGoingId] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState('');
  // GM 取消開放時，確認視窗跟著關閉
  const going = scenes.find((scene) => scene.id === goingId);

  // GM 開放新場景時，清單自動捲到最下面，玩家才看得到
  const listRef = useRef<HTMLUListElement>(null);
  const previousCount = useRef(scenes.length);
  useEffect(() => {
    const list = listRef.current;
    if (list && previousCount.current > 0 && scenes.length > previousCount.current) {
      list.scrollTop = list.scrollHeight;
    }
    previousCount.current = scenes.length;
  }, [scenes.length]);

  async function go(id: string) {
    setIsBusy(true);
    setError('');
    try {
      await onGo(id);
      setGoingId(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '無法前往這個場景。');
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <>
      <section className="game-room__panel game-room__map" aria-labelledby="map-title">
        <h2 id="map-title">場景地圖</h2>
        <div className="scene-scroll">
          {scenes.length === 0 && <div className="game-room__map-content">目前沒有場景地圖</div>}
          <ul
            ref={listRef}
            className="scene-map scene-scroll__list scene-scroll__list--two-rows"
            data-scroll={scenes.length > MAX_VISIBLE_MAP_SCENES}
          >
            {scenes.map((scene) => {
              const isCurrent = scene.id === currentSceneId;
              return (
                <li key={scene.id}>
                  <button
                    type="button"
                    data-go={scene.id}
                    aria-current={isCurrent ? 'location' : undefined}
                    aria-label={isCurrent ? undefined : `前往${scene.name}`}
                    disabled={isCurrent || isDisabled}
                    onClick={() => {
                      setError('');
                      setGoingId(scene.id);
                    }}
                  >
                    <img src={roomAssetUrl(roomCode, scene.id)} alt="" />
                    {scene.isNew && !isCurrent && <span className="scene-map__new">新</span>}
                    <span className="scene-map__name">{scene.name}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </section>
      {going && (
        <div className="scene-map__confirm">
          <ConfirmDialog
            title={`前往「${going.name}」？`}
            confirmLabel="前往"
            busy={isBusy}
            error={error}
            onCancel={() => setGoingId(null)}
            onConfirm={() => void go(going.id)}
          >
            只有你會移動，其他玩家留在原本的場景。
          </ConfirmDialog>
        </div>
      )}
    </>
  );
}
