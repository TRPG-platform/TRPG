import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';

const EMPTY_ERROR = '請輸入 Email';
const FORMAT_ERROR = 'Email 格式不正確';
// 只檢查「長得像 Email」：有 @、@ 後面有點、沒有空白
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * 忘記密碼表單。目前只做畫面和假送出，真的寄信等後端的票。
 * 只收 Email：寄信幾乎免費，簡訊要錢，主流 TRPG 平台也都只用 Email。
 */
export default function ForgotPasswordForm() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [isSent, setIsSent] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // 用 <form> 的 onSubmit：在欄位按 Enter 也等於按按鈕
    event.preventDefault();

    // 已經寄出：按鈕是「完成」，按下去回登入頁
    if (isSent) {
      navigate('/login');
      return;
    }

    if (email.trim() === '') {
      setError(EMPTY_ERROR);
      return;
    }

    if (!EMAIL_PATTERN.test(email.trim())) {
      setError(FORMAT_ERROR);
      return;
    }

    setError('');
    // TODO(後端重設密碼票)：改成呼叫 api/ 資料存取層，真的寄信。
    setIsSent(true);
  }

  return (
    <>
      {/* 寄出後下面已有「重設信會寄出」的說明，這行就不重複顯示 */}
      {!isSent && (
        <p className="forgot-page__lead">輸入註冊時的 Email，我們會寄一封重設密碼的連結給你。</p>
      )}
      <form className="forgot-form" onSubmit={handleSubmit} noValidate>
        {/* 寄出後整個畫面變成「已寄出」說明，Email 欄位就藏起來 */}
        {!isSent && (
          <div className="forgot-form__field">
            <label htmlFor="forgot-email">Email</label>
            <input
              id="forgot-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="player@takoyaki.tw"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                // 重新打字就收掉紅字
                setError('');
              }}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'forgot-email-error' : undefined}
            />
            {error && (
              <p id="forgot-email-error" className="forgot-form__error">
                ⚠ {error}
              </p>
            )}
          </div>
        )}

        {!isSent && (
          <button type="submit" className="forgot-form__submit">
            重設密碼
          </button>
        )}

        {/* 不管帳號存不存在都顯示同一段，避免有人用這頁猜出誰有註冊 */}
        <div className="forgot-form__notice" role="status">
          {isSent && (
            <>
              <p className="forgot-form__notice-main">
                如果該 Email 有對應帳號，重設信會在幾分鐘內寄出。
                <br />
                請開啟信件中的連結設定新密碼（連結 1 小時內有效，且只能用一次）。
              </p>
              <p className="forgot-form__notice-hint">收不到信？檢查垃圾信件夾，或聯繫客服協助。</p>
            </>
          )}
        </div>

        {/* 寄出後「完成」放最下面：先讀說明，再按完成回登入頁 */}
        {isSent && (
          <button type="submit" className="forgot-form__submit">
            完成
          </button>
        )}

        {/* 寄出後已經有「完成」會回登入頁，這行就不重複顯示 */}
        {!isSent && (
          <p className="forgot-form__back">
            想起來了？<Link to="/login">返回登入</Link>
          </p>
        )}
      </form>
    </>
  );
}
