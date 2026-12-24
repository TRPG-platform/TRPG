import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import ConfirmDialog from '../../../components/ConfirmDialog';
import RoomTopNav from '../../../components/RoomTopNav';
import { useFitToScreen } from '../../../components/useFitToScreen';
import { isMockData } from '../../../data/roomLobby';
import { leaveRoom } from '../../../data/roomState';
import LeaveLobbyDialog from './LeaveLobbyDialog';
import './RoomLobbyLayout.css';

// 房間大廳的版面外框，GM（TV-6）和 PL（TV-5）共用。
// 兩種視角只差中間和右邊兩欄：GM 放跑團設定、GM 工具；PL 放角色選擇、GM 公告欄。

interface RoomLobbyLayoutProps {
  /** 左欄：劇本資訊。 */
  scriptInfo: ReactNode;
  /** 上方：標題與房號。 */
  header: ReactNode;
  /** 第二欄：玩家列表。 */
  players: ReactNode;
  /** 第三欄（依視角不同）。 */
  main: ReactNode;
  /** 第四欄（依視角不同）。 */
  aside: ReactNode;
  /** 底部狀態列。 */
  footer: ReactNode;
  /** GM 視角：玩家欄加寬（左右各 5 位），跑團設定欄變窄。 */
  isWidePlayers?: boolean;
  roomCode?: string;
  isGm?: boolean;
}

export default function RoomLobbyLayout({
  scriptInfo,
  header,
  players,
  main,
  aside,
  footer,
  isWidePlayers = false,
  roomCode,
  isGm = false,
}: RoomLobbyLayoutProps) {
  const navigate = useNavigate();
  const [isLeaving, setIsLeaving] = useState(false);
  const fitRef = useFitToScreen<HTMLDivElement>();
  const goHome = () => { void navigate('/'); };

  /** GM 解散房間、玩家退出房間；失敗時由視窗顯示錯誤。 */
  async function endRoom(code: string) {
    if (!isMockData) await leaveRoom(code, isGm);
    goHome();
  }

  return (
    <div ref={fitRef} className={`room-lobby${isWidePlayers ? ' room-lobby--wide-players' : ''}`}>
      {/* 房間內用精簡頂欄（#59）。房號已在標題區顯示，這裡不傳 roomCode。 */}
      <RoomTopNav backLabel="離開房間" onBack={() => setIsLeaving(true)} />
      <main className="room-lobby__body">
        <div className="room-lobby__script">{scriptInfo}</div>
        <div className="room-lobby__header">{header}</div>
        <div className="room-lobby__players">{players}</div>
        <div className="room-lobby__main">{main}</div>
        <div className="room-lobby__aside">{aside}</div>
      </main>
      <div className="room-lobby__footer">{footer}</div>

      {isLeaving && roomCode && (
        <LeaveLobbyDialog
          isGm={isGm}
          onLeave={goHome}
          onEnd={() => endRoom(roomCode)}
          onCancel={() => setIsLeaving(false)}
        />
      )}
      {/* 房間還沒建立（GM 還沒選劇本）：沒有房間可以保留或解散，只確認離開 */}
      {isLeaving && !roomCode && (
        <ConfirmDialog
          title="確定離開房間？"
          confirmLabel="確定離開"
          cancelLabel="留在房間"
          onConfirm={goHome}
          onCancel={() => setIsLeaving(false)}
        >
          離開後會回到首頁。
        </ConfirmDialog>
      )}
    </div>
  );
}
