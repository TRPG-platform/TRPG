import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import TopNav from '../../../components/TopNav';
import { getRoomLobby, isMockData, type RoomLobbyState } from '../../../data/roomLobby';
import { getScriptDraft } from '../../../data/scriptLibrary';
import { ScriptEditorPage } from '../../scripts/ScriptEditorPage';

// GM 大廳「編輯劇本」打開的頁面（/rooms/:roomCode/script），和劇本與素材管理的編輯頁分開：
// 直接打開這個房間的劇本，右下角只有「取消」「儲存」，儲存或取消後回到房間大廳。
// 大廳「場景管理」也打開這一頁，網址多帶 ?tab=scenes，直接顯示「場景設定」分頁。
// 編輯畫面沿用劇本編輯頁（ScriptEditorPage 傳 returnPath），存的是同一份劇本：
// api 模式用房間狀態（GET /api/v1/rooms/:roomCode/state）的劇本 id 讀寫 /api/v1/scripts/:id。

type RoomScript = NonNullable<RoomLobbyState['script']>;

type LoadState =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'not-gm' }
  | { kind: 'no-script' }
  | { kind: 'ready'; script: RoomScript };

/**
 * 劇本編輯頁要讀的劇本 id。api 模式就是房間劇本的 id。
 * mock 模式的「我的劇本」（data/scripts.ts）和劇本編輯頁的本機劇本（data/scriptLibrary.ts）id 不同：
 * 先用房間劇本的 id 找，找不到再用封面檔名對到劇本庫的範例劇本。
 */
function editorScriptId(script: RoomScript): string {
  if (!isMockData) return script.id;
  try {
    if (getScriptDraft(script.id)) return script.id;
  } catch {
    // 本機資料讀取失敗時交給編輯頁顯示錯誤
    return script.id;
  }
  return script.coverUrl?.match(/\/script-covers\/([^/]+)\.webp$/)?.[1] ?? script.id;
}

const MESSAGES: Record<Exclude<LoadState['kind'], 'ready'>, string> = {
  loading: '載入劇本中…',
  error: '讀取房間失敗，請返回房間大廳再試一次。',
  'not-gm': '只有這個房間的 GM 可以編輯劇本。',
  'no-script': '這個房間還沒選擇劇本，請先在房間大廳選擇劇本。',
};

export default function RoomScriptEditPage() {
  const { roomCode = '' } = useParams();
  const [searchParams] = useSearchParams();
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const lobbyPath = `/rooms/${encodeURIComponent(roomCode)}`;

  useEffect(() => {
    const controller = new AbortController();
    getRoomLobby(roomCode, controller.signal)
      .then((lobby) => {
        // 和大廳路由一樣用房間狀態判斷身分；伺服器也只允許劇本擁有者修改
        if (lobby.currentUserId !== lobby.room.gmId) setState({ kind: 'not-gm' });
        else if (!lobby.script) setState({ kind: 'no-script' });
        else setState({ kind: 'ready', script: lobby.script });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ kind: 'error' });
      });
    return () => controller.abort();
  }, [roomCode]);

  if (state.kind === 'ready') {
    return (
      <ScriptEditorPage
        scriptId={editorScriptId(state.script)}
        returnPath={lobbyPath}
        initialTab={searchParams.get('tab') === 'scenes' ? '場景設定' : undefined}
      />
    );
  }

  return (
    <>
      <TopNav hasNavItems={false} hasLogoLink={false} />
      <main className="script-editor">
        <p role={state.kind === 'loading' ? 'status' : 'alert'}>{MESSAGES[state.kind]}</p>
        <Link to={lobbyPath}>返回房間大廳</Link>
      </main>
    </>
  );
}
