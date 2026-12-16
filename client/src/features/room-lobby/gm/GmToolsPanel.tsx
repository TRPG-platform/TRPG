import { Link } from 'react-router';
import type { LobbyAnnouncement } from '../../../data/roomLobby';
import AnnouncementPanel from '../components/AnnouncementPanel';
import LobbyIcon from '../components/LobbyIcon';
import './GmToolsPanel.css';

// GM 大廳右欄（room-lobby「GM announcement」「Start the game」），由上到下：
// - 佈告欄：顯示 GM 公告，右上角編輯鍵打開彈出視窗編輯；「閱讀團務須知」打開團務須知（GM 可在裡面編輯）
// - 同一個按鈕框切成兩半：編輯劇本｜場景管理
//   - 編輯劇本 → 這個房間劇本的編輯頁（/rooms/:roomCode/script，和劇本與素材管理分開）
//   - 場景管理 → 同一頁，直接顯示「場景設定」分頁
//   還沒選劇本時兩個都停用
// 主按鈕（開始跑團）移到底部狀態列，和 PL 的準備按鈕同位置（gm/StartGameButton）。

interface GmToolsPanelProps {
  announcement: LobbyAnnouncement | null;
  gmName: string;
  onEditAnnouncement: () => void;
  onOpenGuide: () => void;
  /** 房間已經選了劇本；還沒選時「編輯劇本」「場景管理」停用。 */
  hasScript: boolean;
  /** 房號，「編輯劇本」「場景管理」連到 /rooms/:roomCode/script。 */
  roomCode: string;
}

export default function GmToolsPanel({
  announcement,
  gmName,
  onEditAnnouncement,
  onOpenGuide,
  hasScript,
  roomCode,
}: GmToolsPanelProps) {
  const scriptPath = `/rooms/${encodeURIComponent(roomCode)}/script`;
  return (
    <div className="gm-tools">
      <AnnouncementPanel
        isEmbedded
        title="佈告欄"
        announcement={announcement}
        gmName={gmName}
        hasGuide
        isGuideEditable
        onOpenGuide={onOpenGuide}
        emptyText="還沒有發布公告，按右上角的編輯鍵開始撰寫。"
        action={
          <button
            type="button"
            className="gm-tools__edit"
            aria-label="編輯佈告欄"
            title="編輯佈告欄"
            onClick={onEditAnnouncement}
          >
            <LobbyIcon name="edit" size={18} />
          </button>
        }
      />

      <div className="gm-tools__split" role="group" aria-label="劇本工具">
        {hasScript ? (
          <>
            <Link className="gm-tools__split-button" to={scriptPath}>
              <LobbyIcon name="scroll" size={18} />
              編輯劇本
            </Link>
            <Link className="gm-tools__split-button" to={`${scriptPath}?tab=scenes`}>
              <LobbyIcon name="folder" size={18} />
              場景管理
            </Link>
          </>
        ) : (
          <>
            <button type="button" className="gm-tools__split-button" disabled title="請先選擇劇本">
              <LobbyIcon name="scroll" size={18} />
              編輯劇本
            </button>
            <button type="button" className="gm-tools__split-button" disabled title="請先選擇劇本">
              <LobbyIcon name="folder" size={18} />
              場景管理
            </button>
          </>
        )}
      </div>
    </div>
  );
}
