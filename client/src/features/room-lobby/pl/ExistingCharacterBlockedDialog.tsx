import { useEffect, useId, useRef } from 'react';
import '../../../components/ConfirmDialog.css';

// GM 打開「禁止玩家使用既有角色」後，玩家已選的既有角色被取消時的提醒（room-lobby「Choose a character for this game」）。
// 只有一顆「確定」，共用的 ConfirmDialog 一定有兩顆按鈕，所以另外寫，沿用它的樣式。
// 按 Esc 或點視窗外面 = 確定。

interface ExistingCharacterBlockedDialogProps {
  onClose: () => void;
}

export default function ExistingCharacterBlockedDialog({
  onClose,
}: ExistingCharacterBlockedDialogProps) {
  const titleId = useId();
  const messageId = useId();
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    confirmRef.current?.focus();
  }, []);

  useEffect(() => {
    // 用 capture 先攔下 Esc：玩家可能正在填新角色，不能把後面的筆記本一起關掉
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  return (
    <div className="confirm-dialog__backdrop" onClick={onClose}>
      <div
        className="confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={messageId}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id={titleId} className="confirm-dialog__title">
          本劇本禁止使用既有角色
        </h2>
        <p id={messageId} className="confirm-dialog__message">
          請重新建立新角色。
        </p>
        <div className="confirm-dialog__actions">
          <button
            ref={confirmRef}
            type="button"
            className="confirm-dialog__button confirm-dialog__button--primary"
            onClick={onClose}
          >
            確定
          </button>
        </div>
      </div>
    </div>
  );
}
