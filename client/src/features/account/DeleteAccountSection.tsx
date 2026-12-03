import { useId, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { signOut } from '../../auth/session';
import { deleteMyAccount } from '../../data/account';

/** Email 不分大小寫、忽略前後空白（和註冊、登入一致）。 */
const normalizeEmail = (value: string) => value.trim().toLowerCase();

/**
 * 刪除帳號：要輸入登入用的 Email 才能按刪除。
 * 刪除後登出並回首頁；角色卡、劇本、房間、訊息的處理由伺服器負責（見 user-account 規格）。
 */
export default function DeleteAccountSection({ email }: { email: string }) {
  const headingId = useId();
  const navigate = useNavigate();
  const [typedEmail, setTypedEmail] = useState('');
  const [error, setError] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  const isConfirmed = normalizeEmail(typedEmail) === normalizeEmail(email);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isConfirmed) return;
    setIsDeleting(true);
    setError('');
    try {
      await deleteMyAccount();
      // 先回到首頁才登出；先登出的話，路由守衛會把還在 /account 的人導去登入頁。
      // flushSync 讓換頁立刻生效，不然登出時畫面可能還停在 /account。
      await navigate('/', { replace: true, flushSync: true });
      signOut();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : '刪除失敗，請再試一次。');
      setIsDeleting(false);
    }
  }

  return (
    <section className="account__card account__card--danger" aria-labelledby={headingId}>
      <h2 id={headingId}>刪除帳號</h2>
      <ul className="account__warning">
        <li>你的角色卡和劇本會全部刪除，無法復原。</li>
        <li>你擔任 GM 的房間會直接結束；你加入的其他房間會把你移出成員。</li>
        <li>你發過的聊天訊息和擲骰紀錄會保留，名稱顯示為「已刪除的使用者」。</li>
      </ul>

      <form className="account__form" onSubmit={submit} noValidate>
        <div className="account__field">
          <label htmlFor="account-delete-email">請輸入你的登入 Email「{email}」以確認刪除</label>
          <input
            id="account-delete-email"
            type="email"
            autoComplete="off"
            value={typedEmail}
            onChange={(event) => setTypedEmail(event.target.value)}
          />
        </div>
        <button type="submit" className="account__danger" disabled={!isConfirmed || isDeleting}>
          {isDeleting ? '刪除中…' : '永久刪除帳號'}
        </button>
        {error && (
          <p className="account__error" role="alert">
            {error}
          </p>
        )}
      </form>
    </section>
  );
}
