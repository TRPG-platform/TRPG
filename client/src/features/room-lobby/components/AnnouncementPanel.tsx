import type { ReactNode } from 'react';
import type { LobbyAnnouncement } from '../../../data/roomLobby';
import { formatDateTime } from '../lobbyFormat';
import LobbyIcon from './LobbyIcon';
import './AnnouncementPanel.css';

// GM 公告欄（room-lobby「GM announcement」）。這裡只負責顯示：
// PL 大廳單獨放一欄；GM 大廳放在右欄上方當「佈告欄」，右上角放編輯鍵（編輯在彈出視窗）。
// 公告是純文字，用 pre-line 保留換行。

interface AnnouncementPanelProps {
  announcement: LobbyAnnouncement | null;
  gmName: string;
  /** 有團務須知時顯示「閱讀團務須知」。 */
  hasGuide: boolean;
  onOpenGuide: () => void;
  /** 團務須知按鈕文字；GM 可編輯時改成「查看／編輯團務須知」。 */
  isGuideEditable?: boolean;
  /** 標題，預設「GM 公告欄」。 */
  title?: string;
  /** 標題右邊的按鈕，例如 GM 的編輯鍵。 */
  action?: ReactNode;
  /** 沒有公告時的文字。 */
  emptyText?: string;
  /** 放在別的面板裡（GM 右欄）：不畫外框。 */
  isEmbedded?: boolean;
}

export default function AnnouncementPanel({
  announcement,
  gmName,
  hasGuide,
  onOpenGuide,
  isGuideEditable = false,
  title = 'GM 公告欄',
  action,
  emptyText = 'GM 還沒有發布公告。',
  isEmbedded = false,
}: AnnouncementPanelProps) {
  return (
    <section
      className={isEmbedded ? 'announcement announcement--embedded' : 'announcement'}
      aria-labelledby="announcement-title"
    >
      <h2 id="announcement-title" className="announcement__title">
        <LobbyIcon name="bolt" size={16} />
        {title}
        {action && <span className="announcement__action">{action}</span>}
      </h2>

      {announcement ? (
        <>
          <div className="announcement__author">
            <span className="announcement__role">GM</span>
            <span>
              <span className="announcement__name">{gmName}</span>
              {announcement.updatedAt && <time className="announcement__time" dateTime={announcement.updatedAt}>
                {formatDateTime(announcement.updatedAt)}
              </time>}
            </span>
          </div>

          <p className="announcement__body">{announcement.body}</p>
        </>
      ) : (
        <p className="announcement__empty">{emptyText}</p>
      )}

      {hasGuide && (
        <button type="button" className="announcement__guide" onClick={onOpenGuide}>
          <LobbyIcon name={isGuideEditable ? 'book' : 'arrowUpRight'} size={16} />
          {isGuideEditable ? '查看／編輯團務須知' : '閱讀團務須知'}
        </button>
      )}
    </section>
  );
}
