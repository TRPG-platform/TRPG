import { useSearchParams, type RouteObject } from 'react-router';
import { getGameRoomPreview } from '../../data';
import GameRoomPage from './GameRoomPage';

function PreviewGameRoom({ role, playerId }: { role: 'gm' | 'pl'; playerId?: string }) {
  const [params] = useSearchParams();
  const preview = getGameRoomPreview();
  if (!preview) return <p>請以 mock 模式啟動遊戲房預覽。</p>;
  const player =
    role === 'pl' && preview.players.find((p) => p.id === (playerId ?? params.get('player')));
  if (player)
    preview.character = {
      ...preview.character,
      id: player.id,
      name: player.name,
      occupation: player.occupation,
    };
  return <GameRoomPage key={role + preview.character.id} role={role} preview={preview} />;
}

export default [
  { path: '/preview/game-room/gm', element: <PreviewGameRoom role="gm" /> },
  { path: '/preview/game-room/pl', element: <PreviewGameRoom role="pl" /> },
  { path: '/preview/game-room/pl2', element: <PreviewGameRoom role="pl" playerId="room-artist" /> },
] satisfies RouteObject[];
