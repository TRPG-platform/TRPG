import { useEffect, useId, useRef, type ReactNode } from 'react';

interface AccountDialogProps {
  title: string;
  /** 對話框內容，通常是一個表單，按鈕列也放在裡面。 */
  children: ReactNode;
  onClose: () => void;
  /** 處理中（例如送出中）時不能用 Esc 或點外面關閉。 */
  isBusy?: boolean;
  /** 紅色標題，用在刪除帳號。 */
  isDanger?: boolean;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * 帳號設定頁的彈窗（修改密碼、刪除帳號，#105）。
 * 共用的 ConfirmDialog 只能放一段文字、確認按鈕也不能停用，所以這裡另外做一個能放表單的版本，
 * 鍵盤操作比照 ConfirmDialog：Esc 或點外面關閉；Tab 只在彈窗裡循環；關閉後焦點回到打開它的按鈕。
 * 一打開焦點放在標了 data-autofocus 的元素（刪除帳號放在「取消」），沒有的話放第一個輸入框。
 */
export default function AccountDialog({
  title,
  children,
  onClose,
  isBusy = false,
  isDanger = false,
}: AccountDialogProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  // 打開時把焦點移進彈窗，關閉時還給原本的按鈕
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    const target =
      dialog?.querySelector<HTMLElement>('[data-autofocus]') ??
      dialog?.querySelector<HTMLElement>(FOCUSABLE);
    target?.focus();
    return () => opener?.focus();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isBusy) {
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = [...dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const first = focusable.at(0);
      const last = focusable.at(-1);
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isBusy, onClose]);

  return (
    <div className="account-dialog__backdrop" onClick={() => !isBusy && onClose()}>
      <div
        ref={dialogRef}
        className="account-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <h2
          id={titleId}
          className={`account-dialog__title${isDanger ? ' account-dialog__title--danger' : ''}`}
        >
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}
