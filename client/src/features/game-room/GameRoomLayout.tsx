import { useCallback, useState, type ReactNode } from 'react';
import RoomTopNav from '../../components/RoomTopNav';
import SessionLogDialog from './SessionLogDialog';
import './GameRoomPage.css';

interface Props {
  roomCode: string;
  onBack: () => void;
  isGm: boolean;
  sidebar: ReactNode;
  scene: ReactNode;
  chat: ReactNode;
  players: ReactNode;
  tools: ReactNode;
  overlay?: ReactNode;
  dialogs?: ReactNode;
  ended?: boolean;
}

export default function GameRoomLayout({
  roomCode,
  onBack,
  isGm,
  sidebar,
  scene,
  chat,
  players,
  tools,
  overlay,
  dialogs,
  ended,
}: Props) {
  // 匯出視窗放在這一層：匯出途中房間結束、畫面換掉時，視窗不會消失
  const [isExporting, setIsExporting] = useState(false);
  const closeExport = useCallback(() => setIsExporting(false), []);
  const exportButton = (
    <button type="button" onClick={() => setIsExporting(true)}>
      匯出團錄
    </button>
  );
  return (
    <main className="game-room">
      <RoomTopNav roomCode={roomCode} backLabel="返回首頁" onBack={onBack} />
      {ended ? (
        <div className="session-log__ended">
          <p role="alert">房間已結束。</p>
          {exportButton}
        </div>
      ) : (
        <div className="game-room__layout">
          <aside className="game-room__sidebar" aria-label={isGm ? 'GM 控制區' : '我的角色'}>
            {sidebar}
          </aside>
          <div className="game-room__center">
            <div className="game-room__scene-anchor">{scene}</div>
            <div className={isGm ? undefined : 'game-room__pl-conversation'}>
              {chat}
              {!isGm && <div className="game-room__pl-players">{players}</div>}
            </div>
          </div>
          {overlay}
          <aside className="game-room__sidebar" aria-label="擲骰、房間資訊與備忘錄">
            {tools}
            {exportButton}
          </aside>
        </div>
      )}
      {dialogs}
      {isExporting && <SessionLogDialog roomCode={roomCode} isGm={isGm} onClose={closeExport} />}
    </main>
  );
}
