import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ADMIN_REASON_MAX_LENGTH } from '@takoyaki/shared';
import '../../components/ConfirmDialog.css';

// 停權、解除停權、下架的確認視窗（#256）：必填「原因」，去掉前後空白後 1–200 字才能按「確定」。
// 外觀沿用共用 ConfirmDialog 的樣式；共用元件沒有輸入框，所以另寫一個。
// 失敗時視窗不關閉並顯示錯誤；成功時由呼叫端關閉。

interface ReasonDialogProps {
  title: ReactNode;
  children?: ReactNode;
  /** 送出原因；丟出錯誤時顯示錯誤訊息，視窗不關閉。 */
  onConfirm: (reason: string) => Promise<void>;
  onCancel: () => void;
}

export default function ReasonDialog({ title, children, onConfirm, onCancel }: ReasonDialogProps) {
  const titleId = useId();
  const inputId = useId();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const length = [...reason.trim()].length;
  const isValid = length >= 1 && length <= ADMIN_REASON_MAX_LENGTH;

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isBusy) onCancel();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isBusy, onCancel]);

  async function submit() {
    if (!isValid || isBusy) return;
    setIsBusy(true);
    setError('');
    try {
      await onConfirm(reason.trim());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '操作失敗，請再試一次。');
      setIsBusy(false);
    }
  }

  return (
    <div className="confirm-dialog__backdrop" onClick={() => !isBusy && onCancel()}>
      <div
        className="confirm-dialog admin-reason"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id={titleId} className="confirm-dialog__title">
          {title}
        </h2>
        {children && <p className="confirm-dialog__message">{children}</p>}
        <div className="admin-reason__field">
          <div className="admin-reason__label-row">
            <label htmlFor={inputId}>原因</label>
            <span
              className={`admin-reason__count${length > ADMIN_REASON_MAX_LENGTH ? ' admin-reason__count--over' : ''}`}
            >
              {length}/{ADMIN_REASON_MAX_LENGTH}
            </span>
          </div>
          <textarea
            ref={inputRef}
            id={inputId}
            rows={3}
            value={reason}
            disabled={isBusy}
            placeholder="必填，會留在操作紀錄"
            onChange={(event) => setReason(event.target.value)}
          />
        </div>
        {error && (
          <p className="confirm-dialog__error" role="alert">
            ⚠ {error}
          </p>
        )}
        <div className="confirm-dialog__actions">
          <button type="button" className="confirm-dialog__button" disabled={isBusy} onClick={onCancel}>
            取消
          </button>
          <button
            type="button"
            className="confirm-dialog__button confirm-dialog__button--primary"
            disabled={!isValid || isBusy}
            onClick={() => void submit()}
          >
            {isBusy ? '處理中…' : '確定'}
          </button>
        </div>
      </div>
    </div>
  );
}
