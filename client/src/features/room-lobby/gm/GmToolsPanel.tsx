import { Link } from 'react-router';
import type { LobbyAnnouncement } from '../../../data/roomLobby';
import AnnouncementPanel from '../components/AnnouncementPanel';
import LobbyIcon from '../components/LobbyIcon';
import './GmToolsPanel.css';

// GM 大廳右欄（room-lobby「GM announcement」「Start the game」），由上到下：
// - 佈告欄：顯示 GM 公告，右上角編輯鍵打開彈出視窗編輯；「閱讀團務須知」打開團務須知（GM 可在裡面編輯）
// - 同一個按鈕框切成兩半：編輯劇本｜場景管理
//   - 編輯劇本 → 劇本與素材管理（/scripts）；還沒選劇本時停用
//   - 場景管理 → 劇本編輯頁（/scripts/new，目前只有新增頁）
// - 主按鈕：還沒選劇本「請先選擇劇本」（停用，從左欄劇本卡選）→「等待所有玩家準備」（停用）→ 全員準備後「開始跑團」
// TODO：頁面可以帶入既有劇本後，改成開啟這個房間的劇本。

interface GmToolsPanelProps {
  announcement: LobbyAnnouncement | null;
  gmName: string;
  onEditAnnouncement: () => void;
  onOpenGuide: () => void;
  /** 房間已經選了劇本（試做：在大廳裡選劇本）。 */
  hasScript: boolean;
  canStart: boolean;
  isStarted: boolean;
  onStart: () => void;
}

export default function GmToolsPanel({
  announcement,
  gmName,
  onEditAnnouncement,
  onOpenGuide,
  hasScript,
  canStart,
  isStarted,
  onStart,
}: GmToolsPanelProps) {
  // 主按鈕三個階段：請先選擇劇本（停用）→ 等待所有玩家準備（停用）→ 開始跑團
  let startLabel = '開始跑團';
  if (isStarted) startLabel = '跑團已開始';
  else if (!hasScript) startLabel = '請先選擇劇本';
  else if (!canStart) startLabel = '等待所有玩家準備';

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
          <Link className="gm-tools__split-button" to="/scripts">
            <LobbyIcon name="scroll" size={18} />
            編輯劇本
          </Link>
        ) : (
          <button type="button" className="gm-tools__split-button" disabled title="請先選擇劇本">
            <LobbyIcon name="scroll" size={18} />
            編輯劇本
          </button>
        )}
        <Link className="gm-tools__split-button" to="/scripts/new?tab=scenes">
          <LobbyIcon name="folder" size={18} />
          場景管理
        </Link>
      </div>

      <button
        type="button"
        className="gm-tools__start"
        disabled={!hasScript || !canStart || isStarted}
        onClick={onStart}
      >
        {hasScript && canStart && !isStarted && <LobbyIcon name="play" size={18} />}
        {startLabel}
      </button>
    </div>
  );
}
