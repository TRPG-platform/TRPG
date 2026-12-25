import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import RoomTopNav from '../../components/RoomTopNav';
import { useFitToScreen } from '../../components/useFitToScreen';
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
  // 整頁依視窗大小等比例縮放成剛好一個畫面，不整頁捲動（和首頁、房間大廳同一套做法，#292）
  const fitRef = useFitToScreen<HTMLElement>();
  const [isExporting, setIsExporting] = useState(false);
  const closeExport = useCallback(() => setIsExporting(false), []);
  // GM 能力值小視窗的底部停在聊天輸入列（＋那一列）上方：
  // 量出輸入列上緣離中間欄底部多遠，存成 --flyout-bottom；版面大小改變時重新量。
  const centerRef = useRef<HTMLDivElement>(null);
  const [flyoutBottom, setFlyoutBottom] = useState(0);
  useLayoutEffect(() => {
    const center = centerRef.current;
    const composer = center?.querySelector('.game-room__composer');
    if (!center || !composer) return;
    const measure = () => {
      const gap = 8;
      // getBoundingClientRect 量到的是縮放後的大小，要換回縮放前的 px 才能放進 CSS 變數
      const rect = center.getBoundingClientRect();
      const scale = center.offsetHeight ? rect.height / center.offsetHeight : 1;
      setFlyoutBottom((rect.bottom - composer.getBoundingClientRect().top) / scale + gap);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(center);
    observer.observe(composer);
    return () => observer.disconnect();
  }, [ended]);
  return (
    <main className="game-room" ref={fitRef}>
      <RoomTopNav roomCode={roomCode} backLabel="返回首頁" onBack={onBack} />
      {ended ? (
        <p role="alert">房間已結束。</p>
      ) : (
        <div className="game-room__layout">
          <aside className="game-room__sidebar" aria-label={isGm ? 'GM 控制區' : '我的角色'}>
            {sidebar}
          </aside>
          <div
            className="game-room__center"
            ref={centerRef}
            style={{ '--flyout-bottom': `${flyoutBottom}px` } as CSSProperties}
          >
            <div className="game-room__scene-anchor">{scene}</div>
            <div className={isGm ? 'game-room__gm-conversation' : 'game-room__pl-conversation'}>
              {chat}
              {!isGm && <div className="game-room__pl-players">{players}</div>}
            </div>
          </div>
          {overlay}
          <aside className="game-room__sidebar" aria-label={isGm ? '擲骰、房間資訊與素材庫' : '擲骰、房間資訊與備忘錄'}>
            {tools}
            <button type="button" onClick={() => setIsExporting(true)}>
              匯出團錄
            </button>
          </aside>
        </div>
      )}
      {dialogs}
      {isExporting && <SessionLogDialog roomCode={roomCode} isGm={isGm} onClose={closeExport} />}
    </main>
  );
}
