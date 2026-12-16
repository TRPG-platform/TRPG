import { useCallback, useEffect, useId, useRef, useState } from 'react';
import SessionLogDialog from './SessionLogDialog';
import '../../components/ConfirmDialog.css';

// 遊戲房左上角「返回首頁」的離開視窗（room-lobby「Leave the game room」）。
// - 暫時離開：房間保持跑團中，之後從首頁「近期開團」或用房號回來。GM 和玩家都有。
// - 結束劇本：只有 GM 有；再按一次確認後關閉房間，所有人離開，劇本標為已完成。
//   確認視窗可以先匯出團錄，匯出後回到確認視窗，由 GM 決定要不要結束。
// 共用的 ConfirmDialog 只有兩顆按鈕，這裡要三個選項，所以另外寫，沿用它的樣式。

interface LeaveGameDialogProps {
  roomCode: string;
  isGm: boolean;
  onLeave: () => void;
  /** GM 結束劇本；失敗時丟出錯誤，視窗顯示訊息、不關閉。 */
  onEnd: () => Promise<void>;
  onCancel: () => void;
}

export default function LeaveGameDialog({ roomCode, isGm, onLeave, onEnd, onCancel }: LeaveGameDialogProps) {
  const titleId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [isConfirmingEnd, setIsConfirmingEnd] = useState(false);
  const [isEnding, setIsEnding] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const closeExport = useCallback(() => setIsExporting(false), []);
  const [error, setError] = useState('');

  // 打開時、切換步驟時和匯出視窗關閉後，焦點放在「取消／返回」，避免按 Enter 誤觸
  useEffect(() => {
    cancelRef.current?.focus();
  }, [isConfirmingEnd, isExporting]);

  useEffect(() => {
    if (isExporting) return; // 匯出視窗自己處理 Esc
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isEnding) onCancel();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isEnding, isExporting, onCancel]);

  async function end() {
    setIsEnding(true);
    setError('');
    try {
      await onEnd();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '結束劇本失敗，請稍後再試');
      setIsEnding(false);
    }
  }

  if (isExporting) return <SessionLogDialog roomCode={roomCode} isGm={isGm} onClose={closeExport} />;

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
          {isConfirmingEnd ? '確定結束劇本？' : '要離開遊戲房嗎？'}
        </h2>
        <p className="confirm-dialog__message">
          {isConfirmingEnd
            ? '房間會關閉，之後無法再從首頁打開這場跑團。想留下紀錄，可以先匯出團錄。'
            : isGm
              ? '暫時離開：房間保持跑團中，之後可以從首頁「近期開團」回來。結束劇本：房間關閉，這場跑團結束。'
              : '暫時離開後房間仍在跑團中，之後可以從首頁「近期開團」或用房號回來。'}
        </p>
        {error && (
          <p className="confirm-dialog__error" role="alert">
            ⚠ {error}
          </p>
        )}
        <div className="confirm-dialog__actions">
          {isConfirmingEnd ? (
            <>
              <button type="button" className="confirm-dialog__button" disabled={isEnding}
                onClick={() => setIsExporting(true)}>
                匯出團錄
              </button>
              <button ref={cancelRef} type="button" className="confirm-dialog__button" disabled={isEnding}
                onClick={() => { setIsConfirmingEnd(false); setError(''); }}>
                返回
              </button>
              <button type="button" className="confirm-dialog__button confirm-dialog__button--primary" disabled={isEnding}
                onClick={() => void end()}>
                {isEnding ? '結束中…' : '確定結束'}
              </button>
            </>
          ) : (
            <>
              {/* 由左至右：暫時離開、結束劇本（只有 GM）、取消 */}
              <button type="button" className="confirm-dialog__button confirm-dialog__button--primary" onClick={onLeave}>
                暫時離開
              </button>
              {isGm && (
                <button type="button" className="confirm-dialog__button" onClick={() => setIsConfirmingEnd(true)}>
                  結束劇本
                </button>
              )}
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
