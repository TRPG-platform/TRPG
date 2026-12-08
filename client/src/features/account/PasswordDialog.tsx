import { useState, type FormEvent } from 'react';
import { AccountError, changePassword } from '../../data/account';
import { getPasswordError } from '../auth/password';
import PasswordInput from '../auth/PasswordInput';
import AccountDialog from './AccountDialog';
// PasswordInput 的眼睛按鈕樣式寫在登入頁的 CSS 裡
import '../auth/LoginPage.css';

type Field = 'current' | 'next' | 'confirm';
type Errors = Partial<Record<Field, string>>;

// 新密碼的規則和註冊相同（auth/password.ts），錯誤文字也一樣
const MESSAGES = {
  current: '請輸入目前密碼',
  confirm: '兩次密碼不一致',
} as const;

const FIELDS: { field: Field; label: string; autoComplete: string }[] = [
  { field: 'current', label: '目前密碼', autoComplete: 'current-password' },
  { field: 'next', label: '新密碼', autoComplete: 'new-password' },
  { field: 'confirm', label: '確認新密碼', autoComplete: 'new-password' },
];

interface PasswordDialogProps {
  onClose: () => void;
  /** 改好之後呼叫，由頁面關閉彈窗並顯示「密碼已更新」。 */
  onChanged: () => void;
}

/** 修改密碼彈窗：目前密碼錯誤時彈窗不關，錯誤顯示在欄位下面。 */
export default function PasswordDialog({ onClose, onChanged }: PasswordDialogProps) {
  const [values, setValues] = useState<Record<Field, string>>({
    current: '',
    next: '',
    confirm: '',
  });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError('');
    const nextErrors: Errors = {};
    if (values.current === '') nextErrors.current = MESSAGES.current;
    const nextPasswordError = getPasswordError(values.next);
    if (nextPasswordError) nextErrors.next = nextPasswordError;
    if (values.confirm !== values.next) nextErrors.confirm = MESSAGES.confirm;
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsSaving(true);
    try {
      await changePassword(values.current, values.next);
      onChanged();
    } catch (error) {
      // 目前密碼錯誤：清掉目前密碼欄，新密碼保留，方便重打
      if (error instanceof AccountError) {
        setErrors({ current: error.message });
        setValues((previous) => ({ ...previous, current: '' }));
      } else {
        setFormError(error instanceof Error ? error.message : '更新失敗，請再試一次。');
      }
      setIsSaving(false);
    }
  }

  return (
    <AccountDialog title="修改密碼" onClose={onClose} isBusy={isSaving}>
      <form className="account__form" onSubmit={submit} noValidate>
        {FIELDS.map(({ field, label, autoComplete }) => {
          const id = `account-password-${field}`;
          return (
            <div className="account__field" key={field}>
              <label htmlFor={id}>{label}</label>
              <PasswordInput
                id={id}
                autoComplete={autoComplete}
                value={values[field]}
                aria-invalid={errors[field] ? true : undefined}
                aria-describedby={errors[field] ? `${id}-error` : undefined}
                onChange={(event) => {
                  setValues((previous) => ({ ...previous, [field]: event.target.value }));
                  setErrors((previous) => ({ ...previous, [field]: undefined }));
                }}
              />
              {errors[field] && (
                <p id={`${id}-error`} className="account__error">
                  {errors[field]}
                </p>
              )}
            </div>
          );
        })}
        <p className="account__hint">更新後，你在其他裝置的登入會被登出，這台裝置不受影響。</p>
        {formError && (
          <p className="account__error" role="alert">
            {formError}
          </p>
        )}
        <div className="account-dialog__actions">
          <button
            type="button"
            className="account__secondary"
            disabled={isSaving}
            onClick={onClose}
          >
            取消
          </button>
          <button type="submit" className="account__primary" disabled={isSaving}>
            {isSaving ? '更新中…' : '更新密碼'}
          </button>
        </div>
      </form>
    </AccountDialog>
  );
}
