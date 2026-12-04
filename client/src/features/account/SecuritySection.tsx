import { useId, useState } from 'react';
import PasswordDialog from './PasswordDialog';

/** 帳號安全：顯示登入用的 Email（不能改），「修改密碼」按鈕打開彈窗。 */
export default function SecuritySection({ email }: { email: string }) {
  const headingId = useId();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [status, setStatus] = useState('');

  return (
    <section className="account__card" aria-labelledby={headingId}>
      <h2 id={headingId}>帳號安全</h2>

      <div className="account__field">
        <span className="account__label">登入 Email</span>
        <p className="account__readonly">{email}</p>
      </div>

      <button
        type="button"
        className="account__secondary account__start"
        onClick={() => {
          setStatus('');
          setIsDialogOpen(true);
        }}
      >
        修改密碼
      </button>

      <p className="account__status" role="status">
        {status}
      </p>

      {isDialogOpen && (
        <PasswordDialog
          onClose={() => setIsDialogOpen(false)}
          onChanged={() => {
            setIsDialogOpen(false);
            setStatus('密碼已更新，其他裝置的登入已登出');
          }}
        />
      )}
    </section>
  );
}
