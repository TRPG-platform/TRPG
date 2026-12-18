import { useCallback, useState } from 'react';
import { Link, useLocation } from 'react-router';
import SessionLogDialog from '../game-room/SessionLogDialog';
import './game-end.css';

/** 遊戲房跳過來時帶的資料；直接輸入網址時沒有，就不顯示「匯出團錄」 */
interface GameEndState {
  roomCode: string;
  isGm: boolean;
}

export default function GameEndPage() {
  const room = useLocation().state as GameEndState | null;
  const [isExporting, setIsExporting] = useState(false);
  const closeExport = useCallback(() => setIsExporting(false), []);

  return (
    <main className="game-end-page" aria-labelledby="game-end-title">
      <img
        className="game-end-page__illustration"
        src="/game-end/IMG_9027.png"
        alt="吃完的章魚燒紙盒，盒內留著醬汁與竹籤"
        width="2048"
        height="1422"
      />
      <div className="game-end-page__message">
        <h1 id="game-end-title">大家都吃飽了。</h1>
        <p lang="ja">ごちそうさまでした(°∀°。)</p>
      </div>
      <div className="game-end-page__actions">
        <Link className="game-end-page__button" to="/">
          返回首頁
        </Link>
        {room && (
          <button
            type="button"
            className="game-end-page__button game-end-page__button--primary"
            onClick={() => setIsExporting(true)}
          >
            匯出團錄
          </button>
        )}
      </div>
      {room && isExporting && (
        <SessionLogDialog roomCode={room.roomCode} isGm={room.isGm} onClose={closeExport} />
      )}
    </main>
  );
}
