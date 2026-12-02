import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { redirectAfterLogin, signIn } from '../../auth/session';
import { getEmailError } from './email';
import { getPasswordError } from './password';
import googleLogo from './google-logo.svg';
import discordLogo from './discord-logo.svg';

type Field = 'email' | 'password';
type Errors = Partial<Record<Field, string>>;

interface LoginFormProps {
  /** 點「立即註冊」時切成註冊表單（#61）。 */
  onSwitchToRegister: () => void;
}

/** 登入框（Figma TV-4 右側）。目前只做畫面和假登入，真的登入等後端登入票。 */
export default function LoginForm({ onSwitchToRegister }: LoginFormProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const navigate = useNavigate();
  const location = useLocation();
  const [errors, setErrors] = useState<Errors>({});
  const [isSocialNoticeShown, setIsSocialNoticeShown] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // 用 <form> 的 onSubmit：在任一欄按 Enter 都等於按「立即登入」
    event.preventDefault();

    const nextErrors: Errors = {};
    const emailError = getEmailError(email);
    const passwordError = getPasswordError(password);
    if (emailError) nextErrors.email = emailError;
    if (passwordError) nextErrors.password = passwordError;
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    // 假登入（#10）：切成「已登入」，再導回原本被擋下來的頁面（網址的 ?redirect=，沒有就回首頁）。
    // replace：登入頁不留在瀏覽紀錄裡，按上一頁不會又回到登入頁。
    // TODO(後端登入票)：改成呼叫 api/ 資料存取層的登入，成功後才 signIn()。
    signIn();
    navigate(redirectAfterLogin(location.search), { replace: true });
  }

  return (
    <form className="login-form" onSubmit={handleSubmit} noValidate>
      <div className="login-form__field">
        <label htmlFor="login-email">Email</label>
        <input
          id="login-email"
          name="email"
          type="email"
          autoComplete="username"
          placeholder="請輸入註冊時的 Email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={errors.email ? 'login-email-error' : undefined}
        />
        {errors.email && (
          <p id="login-email-error" className="login-form__error">
            ⚠ {errors.email}
          </p>
        )}
      </div>

      <div className="login-form__field">
        <label htmlFor="login-password">密碼</label>
        <input
          id="login-password"
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="請輸入密碼"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          aria-invalid={errors.password ? true : undefined}
          aria-describedby={errors.password ? 'login-password-error' : undefined}
        />
        {/* 錯誤提示在左、忘記密碼在右；忘記密碼頁另開 PR 做 */}
        <div className="login-form__field-footer">
          {errors.password && (
            <p id="login-password-error" className="login-form__error">
              ⚠ {errors.password}
            </p>
          )}
          <Link to="/forgot-password" className="login-form__forgot">
            忘記密碼？
          </Link>
        </div>
      </div>

      <button type="submit" className="login-form__submit">
        立即登入
      </button>

      {/* Google／Discord 登入要不要做、哪一階段做，開會再決定；先放按鈕 */}
      <div className="login-form__social">
        <button
          type="button"
          className="login-form__social-button"
          onClick={() => setIsSocialNoticeShown(true)}
        >
          <img className="login-form__social-logo" src={googleLogo} alt="" />
          使用 Google 帳號
        </button>
        <button
          type="button"
          className="login-form__social-button"
          onClick={() => setIsSocialNoticeShown(true)}
        >
          <img className="login-form__social-logo" src={discordLogo} alt="" />
          使用 Discord 帳號
        </button>
      </div>
      <p className="login-form__notice" role="status">
        {isSocialNoticeShown ? '這個登入方式尚未開放' : ''}
      </p>

      <p className="login-form__register">
        沒有帳號嗎？
        <button type="button" className="login-form__switch" onClick={onSwitchToRegister}>
          立即註冊
        </button>
      </p>
    </form>
  );
}
