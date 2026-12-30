import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { rememberReturnPath, returnPathFrom } from '../../auth/returnPath';
import { signIn } from '../../auth/session';
import { getEmailError } from './email';
import { focusFirstError } from './focusFirstError';
import { getPasswordError } from './password';
import PasswordInput from './PasswordInput';
import { isEmailTaken } from './registerMock';
import { dataSource } from '../../data';
import { login } from '../../data/auth';
import googleLogo from './google-logo.svg';
import discordLogo from './discord-logo.svg';

type Field = 'email' | 'password';
type Errors = Partial<Record<Field, string>>;

/** 每個欄位的 id，照畫面由上到下排；送出有錯時游標跳到第一個有錯的欄位。 */
const FIELD_IDS: Record<Field, string> = { email: 'login-email', password: 'login-password' };

/** Google 登入失敗時，後端轉回 /login?google=…，這裡對應要顯示的話（#207）。 */
const GOOGLE_ERRORS: Record<string, string> = {
  failed: 'Google 登入失敗，請再試一次',
  cancelled: '已取消 Google 登入',
  deleted: '此帳號已刪除',
  suspended: '此帳號已被停權', // 管理員停權（#256）
  unverified: '這個 Google 帳號的信箱還沒驗證，無法登入',
  unavailable: 'Google 登入尚未開放',
};

/** Discord 登入失敗時，後端轉回 /login?discord=…（#214）。 */
const DISCORD_ERRORS: Record<string, string> = {
  failed: 'Discord 登入失敗，請再試一次',
  cancelled: '已取消 Discord 登入',
  deleted: '此帳號已刪除',
  suspended: '此帳號已被停權', // 管理員停權（#256）
  unverified: '這個 Discord 帳號沒有驗證過的信箱，請先到 Discord 驗證',
  unavailable: 'Discord 登入尚未開放',
};

/** 從網址 ?google= 或 ?discord= 找出第三方登入失敗要顯示的話。 */
function socialLoginError(search: string): string {
  const params = new URLSearchParams(search);
  return (
    GOOGLE_ERRORS[params.get('google') ?? ''] ?? DISCORD_ERRORS[params.get('discord') ?? ''] ?? ''
  );
}

/** 「此帳號未註冊」浮動提示顯示多久（毫秒）。 */
const TOAST_DURATION = 3000;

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
  const [serverError, setServerError] = useState(() => socialLoginError(location.search));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSocialNoticeShown, setIsSocialNoticeShown] = useState(false);
  // 0 是不顯示；每次要顯示就換一個新的數字，連按兩次才會重新計時
  const [toastId, setToastId] = useState(0);

  useEffect(() => {
    if (toastId === 0) return;
    const timer = window.setTimeout(() => setToastId(0), TOAST_DURATION);
    return () => window.clearTimeout(timer);
  }, [toastId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // 用 <form> 的 onSubmit：在任一欄按 Enter 都等於按「立即登入」
    event.preventDefault();
    if (isSubmitting) return;
    setServerError('');

    const nextErrors: Errors = {};
    const emailError = getEmailError(email);
    const passwordError = getPasswordError(password);
    if (emailError) nextErrors.email = emailError;
    if (passwordError) nextErrors.password = passwordError;
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setToastId(0);
      focusFirstError(FIELD_IDS, nextErrors);
      return;
    }

    // mock 模式：沒註冊過的 Email 跳出提示並清空密碼，Email 留著讓使用者改。
    // api 模式由登入 API 的回應判斷，錯誤訊息顯示在下面的 catch。
    if (dataSource === 'mock' && !isEmailTaken(email)) {
      setPassword('');
      setToastId((id) => id + 1);
      return;
    }

    // api 模式先呼叫登入 API，成功後才 signIn()；mock 模式直接切成「已登入」（#10）。
    // 接著導回原本被擋下來的頁面（網址的 ?redirect=，沒有就回首頁）。
    // replace：登入頁不留在瀏覽紀錄裡，按上一頁不會又回到登入頁。
    try {
      setIsSubmitting(true);
      if (dataSource === 'api') await login(email.trim(), password);
      const returnPath = returnPathFrom(location.search);
      signIn();
      navigate(returnPath, { replace: true });
    } catch (error) {
      setServerError(error instanceof Error ? error.message : '登入失敗');
      setPassword('');
    } finally { setIsSubmitting(false); }
  }

  /** 整頁跳到後端，再轉去 Google 或 Discord；登入後會回到首頁，由 RequireAuth 帶去記住的頁面。 */
  function startSocialLogin(provider: 'google' | 'discord') {
    if (dataSource !== 'api') {
      setIsSocialNoticeShown(true);
      return;
    }
    rememberReturnPath(returnPathFrom(location.search));
    window.location.assign(`/api/v1/auth/${provider}`);
  }

  return (
    <form className="login-form" onSubmit={(event) => { void handleSubmit(event); }} noValidate>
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

      <div className="login-form__field login-form__field--with-toast">
        <label htmlFor="login-password">密碼</label>
        <PasswordInput
          id="login-password"
          name="password"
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
          {/* 帶 fromLogin：忘記密碼頁的「返回登入」就能回上一頁，不會多疊一頁登入頁（#115） */}
          <Link
            to="/forgot-password"
            state={{ fromLogin: true }}
            className="login-form__forgot"
          >
            忘記密碼？
          </Link>
        </div>
        {toastId > 0 && (
          <p key={toastId} className="login-form__toast" role="alert">
            此帳號未註冊
          </p>
        )}
      </div>

      {serverError && <p role="alert" className="login-form__error">{serverError}</p>}
      <button type="submit" className="login-form__submit" disabled={isSubmitting}>
        {isSubmitting ? '登入中…' : '立即登入'}
      </button>

      {/* Google（#207）、Discord（#214）登入：api 模式整頁跳到後端，再轉去那一家；mock 模式沒有後端，照舊顯示尚未開放 */}
      <div className="login-form__social">
        <button
          type="button"
          className="login-form__social-button"
          onClick={() => startSocialLogin('google')}
        >
          <img className="login-form__social-logo" src={googleLogo} alt="" />
          使用 Google 帳號
        </button>
        <button
          type="button"
          className="login-form__social-button"
          onClick={() => startSocialLogin('discord')}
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
