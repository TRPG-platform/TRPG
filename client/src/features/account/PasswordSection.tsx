import { useId, useState, type FormEvent } from 'react';
import { AccountError, changePassword } from '../../data/account';

const MIN_PASSWORD_LENGTH = 8;

type Field = 'current' | 'next' | 'confirm';
type Errors = Partial<Record<Field, string>>;

// 錯誤文字和註冊表單一致（user-account「Register an account」）
const MESSAGES = {
  current: '請輸入目前密碼',
  next: '密碼至少 8 個字元',
  confirm: '兩次密碼不一致',
} as const;

const FIELDS: { field: Field; label: string; autoComplete: string }[] = [
  { field: 'current', label: '目前密碼', autoComplete: 'current-password' },
  { field: 'next', label: '新密碼', autoComplete: 'new-password' },
  { field: 'confirm', label: '確認新密碼', autoComplete: 'new-password' },
];

/** 帳號安全：顯示登入用的 Email（不能改）、修改密碼。 */
export default function PasswordSection({ email }: { email: string }) {
  const headingId = useId();
  const [values, setValues] = useState<Record<Field, string>>({
    current: '',
    next: '',
    confirm: '',
  });
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus('');
    const nextErrors: Errors = {};
    if (values.current === '') nextErrors.current = MESSAGES.current;
    if (values.next.length < MIN_PASSWORD_LENGTH) nextErrors.next = MESSAGES.next;
    if (values.confirm !== values.next) nextErrors.confirm = MESSAGES.confirm;
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsSaving(true);
    try {
      await changePassword(values.current, values.next);
      setValues({ current: '', next: '', confirm: '' });
      setStatus('密碼已更新');
    } catch (error) {
      // 目前密碼錯誤：清掉目前密碼欄，新密碼保留，方便重打
      if (error instanceof AccountError) {
        setErrors({ current: error.message });
        setValues((previous) => ({ ...previous, current: '' }));
      } else {
        setStatus(error instanceof Error ? error.message : '更新失敗，請再試一次。');
      }
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="account__card" aria-labelledby={headingId}>
      <h2 id={headingId}>帳號安全</h2>

      <div className="account__field">
        <span className="account__label">登入 Email</span>
        <p className="account__readonly">{email}</p>
      </div>

      <form className="account__form" onSubmit={submit} noValidate>
        <h3>修改密碼</h3>
        {FIELDS.map(({ field, label, autoComplete }) => {
          const id = `account-password-${field}`;
          return (
            <div className="account__field" key={field}>
              <label htmlFor={id}>{label}</label>
              <input
                id={id}
                type="password"
                autoComplete={autoComplete}
                value={values[field]}
                aria-invalid={errors[field] ? true : undefined}
                aria-describedby={errors[field] ? `${id}-error` : undefined}
                onChange={(event) => {
                  setValues((previous) => ({ ...previous, [field]: event.target.value }));
                  setErrors((previous) => ({ ...previous, [field]: undefined }));
                  setStatus('');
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
        <button type="submit" className="account__primary" disabled={isSaving}>
          {isSaving ? '更新中…' : '更新密碼'}
        </button>
      </form>

      <p className="account__status" role="status">
        {status}
      </p>
    </section>
  );
}
