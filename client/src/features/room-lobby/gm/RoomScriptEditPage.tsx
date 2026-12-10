import type { Script } from '@takoyaki/shared';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import TopNav from '../../../components/TopNav';
import { getScriptDraft } from '../../../data/scriptLibrary';
import { getRoomLobby } from '../../../data/roomLobby';
import { ScriptEditorPage } from '../../scripts/ScriptEditorPage';

// GM 大廳「編輯劇本」打開的頁面（/rooms/:roomCode/script），和劇本與素材管理的編輯頁分開：
// 直接打開這個房間的劇本，右下角只有「取消」「儲存」，儲存或取消後回到房間大廳。
// 編輯畫面沿用劇本編輯頁（ScriptEditorPage 傳 returnPath），存的是同一份劇本。

/**
 * 假資料的「我的劇本」（data/scripts.ts）和劇本編輯頁的本機劇本（data/scriptLibrary.ts）id 不同：
 * 先用房間劇本的 id 找，找不到再用封面檔名對到劇本庫的範例劇本。
 * TODO(script-library)：劇本接上同一個 API 後兩邊是同一個 id，拿掉這段對照。
 */
function editorScriptId(script: Script): string {
  try {
    if (getScriptDraft(script.id)) return script.id;
  } catch {
    // 本機資料讀取失敗時交給編輯頁顯示錯誤
    return script.id;
  }
  return script.coverUrl?.match(/\/script-covers\/([^/]+)\.webp$/)?.[1] ?? script.id;
}

export default function RoomScriptEditPage() {
  const { roomCode = '' } = useParams();
  const [script, setScript] = useState<Script | null | undefined>(undefined);
  const [hasLoadError, setHasLoadError] = useState(false);
  const lobbyPath = `/rooms/${encodeURIComponent(roomCode)}`;

  useEffect(() => {
    const controller = new AbortController();
    getRoomLobby(roomCode, controller.signal)
      .then((lobby) => setScript(lobby.script))
      .catch(() => {
        if (!controller.signal.aborted) setHasLoadError(true);
      });
    return () => controller.abort();
  }, [roomCode]);

  if (script) {
    return <ScriptEditorPage scriptId={editorScriptId(script)} returnPath={lobbyPath} />;
  }

  let message = '載入劇本中…';
  if (hasLoadError) message = '讀取房間失敗，請返回房間大廳再試一次。';
  else if (script === null) message = '這個房間還沒選擇劇本，請先在房間大廳選擇劇本。';

  return (
    <>
      <TopNav hasNavItems={false} hasLogoLink={false} />
      <main className="script-editor">
        <p role={hasLoadError || script === null ? 'alert' : 'status'}>{message}</p>
        <Link to={lobbyPath}>返回房間大廳</Link>
      </main>
    </>
  );
}
