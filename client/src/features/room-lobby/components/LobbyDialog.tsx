import { useEffect, useId, useRef, type ReactNode } from 'react';
import './LobbyDialog.css';

// 大廳裡的資訊視窗外框（劇本預覽、選擇劇本共用）。
// 和共用的 ConfirmDialog 一樣：按 Esc 或點視窗外面就關閉，打開時焦點放在關閉鍵。

interface LobbyDialogProps {
  title: ReactNode;
  children: ReactNode;
  /** 視窗底部的按鈕列；不傳就沒有。 */
  actions?: ReactNode;
  onClose: () => void;
}

export default function LobbyDialog({ title, children, actions, onClose }: LobbyDialogProps) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div className="lobby-dialog__backdrop" onClick={onClose}>
      <div
        className="lobby-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="lobby-dialog__header">
          <h2 id={titleId} className="lobby-dialog__title">
            {title}
          </h2>
          <button
            ref={closeRef}
            type="button"
            className="lobby-dialog__close"
            aria-label="關閉"
            onClick={onClose}
          >
            ✕
          </button>
        </header>
        <div className="lobby-dialog__body">{children}</div>
        {actions && <footer className="lobby-dialog__actions">{actions}</footer>}
      </div>
    </div>
  );
}
