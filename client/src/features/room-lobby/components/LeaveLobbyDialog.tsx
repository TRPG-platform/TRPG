import { useEffect, useId, useRef, useState } from 'react';
import '../../../components/ConfirmDialog.css';

// 等待大廳左上角「離開房間」的視窗（room-lobby「Leave the lobby」）。
// - 暫時離開：還是成員，之後從首頁「近期開團」或用房號回來。GM 和玩家都有。
// - 解散房間：只有 GM 有；再按一次確認後房間結束，所有人離開。
// - 退出房間：只有玩家有；再按一次確認後空出座位。
// 步驟和遊戲房的 LeaveGameDialog 一樣，只有選項和文字不同。

interface LeaveLobbyDialogProps {
  isGm: boolean;
  onLeave: () => void;
  /** GM 解散房間、玩家退出房間；失敗時丟出錯誤，視窗顯示訊息、不關閉。 */
  onEnd: () => Promise<void>;
  onCancel: () => void;
}

const END_TEXT = {
  gm: {
    label: '解散房間', title: '確定解散房間？', confirm: '確定解散', busy: '解散中…',
    message: '解散後房間會結束，所有玩家都會回到首頁。', failed: '解散房間失敗，請稍後再試',
  },
  pl: {
    label: '退出房間', title: '確定退出房間？', confirm: '確定退出', busy: '退出中…',
    message: '退出後座位會空出來，想回來要重新輸入房號。', failed: '退出房間失敗，請稍後再試',
  },
};

export default function LeaveLobbyDialog({ isGm, onLeave, onEnd, onCancel }: LeaveLobbyDialogProps) {
  const text = isGm ? END_TEXT.gm : END_TEXT.pl;
  const titleId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [isConfirmingEnd, setIsConfirmingEnd] = useState(false);
  const [isEnding, setIsEnding] = useState(false);
  const [error, setError] = useState('');

  // 打開時和切換步驟時，焦點放在「取消／返回」，避免按 Enter 誤觸
  useEffect(() => {
    cancelRef.current?.focus();
  }, [isConfirmingEnd]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isEnding) onCancel();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isEnding, onCancel]);

  async function end() {
    setIsEnding(true);
    setError('');
    try {
      await onEnd();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : text.failed);
      setIsEnding(false);
    }
  }

  return (
    <div className="confirm-dialog__backdrop" onClick={() => !isEnding && onCancel()}>
      <div
        className="confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id={titleId} className="confirm-dialog__title">
          {isConfirmingEnd ? text.title : '要離開房間嗎？'}
        </h2>
        <p className="confirm-dialog__message">
          {isConfirmingEnd
            ? text.message
            : isGm
              ? '暫時離開：房間會保留，之後可以從首頁「近期開團」回來。解散房間：房間結束，所有人離開。'
              : '暫時離開：座位會保留，之後可以從首頁「近期開團」回來。退出房間：空出座位。'}
        </p>
        {error && (
          <p className="confirm-dialog__error" role="alert">
            ⚠ {error}
          </p>
        )}
        <div className="confirm-dialog__actions">
          {isConfirmingEnd ? (
            <>
              <button ref={cancelRef} type="button" className="confirm-dialog__button" disabled={isEnding}
                onClick={() => { setIsConfirmingEnd(false); setError(''); }}>
                返回
              </button>
              <button type="button" className="confirm-dialog__button confirm-dialog__button--primary" disabled={isEnding}
                onClick={() => void end()}>
                {isEnding ? text.busy : text.confirm}
              </button>
            </>
          ) : (
            <>
              {/* 由左至右：暫時離開、解散房間（GM）或退出房間（玩家）、取消 */}
              <button type="button" className="confirm-dialog__button confirm-dialog__button--primary" onClick={onLeave}>
                暫時離開
              </button>
              <button type="button" className="confirm-dialog__button" onClick={() => setIsConfirmingEnd(true)}>
                {text.label}
              </button>
              <button ref={cancelRef} type="button" className="confirm-dialog__button" onClick={onCancel}>
                取消
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
