import { useEffect, useId, useRef, type ReactNode } from 'react';
import './InfoDialog.css';

// 共用資訊視窗外框：放一大段內容（劇本預覽、角色卡、團務須知……），可選底部按鈕列。
// 和 ConfirmDialog 一樣：按 Esc 或點視窗外面就關閉，打開時焦點放在關閉鍵。
// 「要使用者再按一次確認」的情況請用 ConfirmDialog。
//
// 用法：
//   {isOpen && (
//     <InfoDialog title="角色卡" onClose={() => setIsOpen(false)}>
//       …內容…
//     </InfoDialog>
//   )}
// 底部按鈕可用 className="info-dialog__button"（主要按鈕再加 info-dialog__button--primary）。

interface InfoDialogProps {
  title: ReactNode;
  children: ReactNode;
  /** 視窗底部的按鈕列；不傳就沒有。 */
  actions?: ReactNode;
  onClose: () => void;
}

export default function InfoDialog({ title, children, actions, onClose }: InfoDialogProps) {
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
    <div className="info-dialog__backdrop" onClick={onClose}>
      <div
        className="info-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="info-dialog__header">
          <h2 id={titleId} className="info-dialog__title">
            {title}
          </h2>
          <button
            ref={closeRef}
            type="button"
            className="info-dialog__close"
            aria-label="關閉"
            onClick={onClose}
          >
            ✕
          </button>
        </header>
        <div className="info-dialog__body">{children}</div>
        {actions && <footer className="info-dialog__actions">{actions}</footer>}
      </div>
    </div>
  );
}
