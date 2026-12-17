import { useEffect, useId, useRef, useState } from 'react';
import '../../../components/ConfirmDialog.css';

// GM 踢除玩家前的確認視窗（room-lobby「Remove a player」）。
// 按鈕順序是「確定、取消」，和共用的 ConfirmDialog 相反，所以另外寫，沿用它的樣式。
// 打開時焦點放在「取消」，避免按 Enter 誤踢；按 Esc 或點視窗外面 = 取消。

interface KickPlayerDialogProps {
  /** 玩家列表上顯示的名字。 */
  playerName: string;
  /** 踢除；失敗時丟出錯誤，視窗顯示訊息、不關閉。 */
  onKick: () => Promise<void>;
  onCancel: () => void;
}

export default function KickPlayerDialog({ playerName, onKick, onCancel }: KickPlayerDialogProps) {
  const titleId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [isKicking, setIsKicking] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    cancelRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isKicking) onCancel();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isKicking, onCancel]);

  async function kick() {
    setIsKicking(true);
    setError('');
    try {
      await onKick();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '踢除玩家失敗，請稍後再試');
      setIsKicking(false);
    }
  }

  return (
    <div className="confirm-dialog__backdrop" onClick={() => !isKicking && onCancel()}>
      <div
        className="confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id={titleId} className="confirm-dialog__title">
          確定踢除「{playerName}」玩家？
        </h2>
        <p className="confirm-dialog__message">踢除後，對方會回到首頁，座位會空出來。</p>
        {error && (
          <p className="confirm-dialog__error" role="alert">
            ⚠ {error}
          </p>
        )}
        <div className="confirm-dialog__actions">
          <button
            type="button"
            className="confirm-dialog__button confirm-dialog__button--primary"
            disabled={isKicking}
            onClick={() => void kick()}
          >
            {isKicking ? '踢除中…' : '確定'}
          </button>
          <button
            ref={cancelRef}
            type="button"
            className="confirm-dialog__button"
            disabled={isKicking}
            onClick={onCancel}
          >
            取消
          </button>
        </div>
      </div>
    </div>
  );
}
