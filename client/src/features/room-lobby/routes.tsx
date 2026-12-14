import { Navigate, useParams, useSearchParams, type RouteObject } from 'react-router';
import { useEffect, useState } from 'react';
import { isMockData } from '../../data/roomLobby';
import { loadRoomState } from '../../data/roomState';
import GmRoomLobbyPage from './GmRoomLobbyPage';
import PlRoomLobbyPage from './PlRoomLobbyPage';
import RoomScriptEditPage from './gm/RoomScriptEditPage';

// 房間大廳（room-lobby）。路由由 client/src/App.tsx 自動收集。
// 預設顯示 GM 大廳；網址加上 ?view=pl 顯示 PL 大廳（例如 /rooms/A7F3K9?view=pl）。
// TODO(account-auth)：有登入狀態後，改成依目前使用者是不是 GM 自動切換，並拿掉 ?view=pl。

/**
 * 本機測試用：首頁「建立房間」連到 /rooms/new，先直接帶進假資料房間 A7F3K9，
 * GM 複製的房號才和玩家在「加入房間」輸入的一致。
 * TODO(建立房間)：有建立房間流程（產生房號）後刪掉這條路由。
 */
const MOCK_ROOM_CODE = 'A7F3K9';

function RoomLobbyRoute() {
  const { roomCode = '' } = useParams();
  const [searchParams] = useSearchParams();
  const [role, setRole] = useState<'gm' | 'pl' | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (isMockData) return;
    const controller = new AbortController();
    loadRoomState(roomCode, controller.signal).then((state) => {
      setRole(state.currentUserId === state.room.gmId ? 'gm' : 'pl');
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : '讀取房間失敗');
    });
    return () => controller.abort();
  }, [roomCode]);

  if (!isMockData && error) return <p role="alert">{error}</p>;
  if (!isMockData && !role) return <p role="status">讀取房間中…</p>;

  return (isMockData ? searchParams.get('view') === 'pl' : role === 'pl') ? (
    <PlRoomLobbyPage roomCode={roomCode} />
  ) : (
    <GmRoomLobbyPage roomCode={roomCode} />
  );
}

export default [
  // 固定路徑 /rooms/new 會優先於 /rooms/:roomCode 比對，不會被當成房號
  { path: '/rooms/new', element: isMockData ? <Navigate to={`/rooms/${MOCK_ROOM_CODE}`} replace /> : <GmRoomLobbyPage roomCode="" /> },
  { path: '/rooms/:roomCode', element: <RoomLobbyRoute /> },
  // GM 大廳「編輯劇本」：直接編輯這個房間的劇本，儲存或取消後回到大廳
  { path: '/rooms/:roomCode/script', element: <RoomScriptEditPage /> },
] satisfies RouteObject[];
