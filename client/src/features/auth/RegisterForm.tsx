import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { signIn } from '../../auth/session';
import { isAccountTaken } from './registerMock';

type Field = 'account' | 'email' | 'displayName' | 'password' | 'confirmPassword';
type Errors = Partial<Record<Field, string>>;

// 規則與錯誤文字照 account-auth 規格「Register an account」。
const ACCOUNT_PATTERN = /^[A-Za-z0-9_]{4,20}$/;
// 只做基本格式檢查（有 @ 和網域），真的收不收得到信要等寄驗證信才知道
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;
const MAX_DISPLAY_NAME_LENGTH = 20;

const ERROR_MESSAGES = {
  accountFormat: '帳號需為 4–20 個英數字或底線',
  accountTaken: '此帳號已被使用',
  email: '請輸入正確的 Email',
  displayName: '暱稱需為 1–20 個字',
  password: '密碼至少 8 個字元',
  confirmPassword: '兩次密碼不一致',
} as const;

interface RegisterFormProps {
  /** 點「返回登入」時切回登入表單。 */
  onSwitchToLogin: () => void;
}

/** 註冊表單（#61）。跟登入表單放在同一張卡片裡切換；目前只做畫面和假註冊。 */
export default function RegisterForm({ onSwitchToLogin }: RegisterFormProps) {
  const [account, setAccount] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const navigate = useNavigate();

  function validate(): Errors {
    const nextErrors: Errors = {};
    if (!ACCOUNT_PATTERN.test(account)) {
      nextErrors.account = ERROR_MESSAGES.accountFormat;
    } else if (isAccountTaken(account)) {
      nextErrors.account = ERROR_MESSAGES.accountTaken;
    }
    if (!EMAIL_PATTERN.test(email.trim())) {
      nextErrors.email = ERROR_MESSAGES.email;
    }
    // 用 Array.from 算字數，表情符號之類的字才不會被算成兩個
    const nameLength = Array.from(displayName.trim()).length;
    if (nameLength < 1 || nameLength > MAX_DISPLAY_NAME_LENGTH) {
      nextErrors.displayName = ERROR_MESSAGES.displayName;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      nextErrors.password = ERROR_MESSAGES.password;
    }
    if (confirmPassword !== password) {
      nextErrors.confirmPassword = ERROR_MESSAGES.confirmPassword;
    }
    return nextErrors;
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // 用 <form> 的 onSubmit：在任一欄按 Enter 都等於按「立即註冊」
    event.preventDefault();

    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      // 規格：有錯時兩個密碼欄都清空
      setPassword('');
      setConfirmPassword('');
      return;
    }

    // 假登入（#10）：註冊完就是登入狀態，依規格回首頁。
    // TODO(後端註冊票)：改成呼叫 api/ 資料層的 POST /api/auth/register，成功後才 signIn()。
    signIn();
    navigate('/', { replace: true });
  }

  return (
    <form className="login-form" onSubmit={handleSubmit} noValidate>
      <p className="login-form__heading">建立新帳號</p>

      <div className="login-form__field">
        <label htmlFor="register-account">帳號</label>
        <input
          id="register-account"
          name="account"
          type="text"
          autoComplete="username"
          placeholder="4–20 個英數字或底線"
          value={account}
          onChange={(event) => setAccount(event.target.value)}
          aria-invalid={errors.account ? true : undefined}
          aria-describedby={errors.account ? 'register-account-error' : undefined}
        />
        {errors.account && (
          <p id="register-account-error" className="login-form__error">
            ⚠ {errors.account}
          </p>
        )}
      </div>

      <div className="login-form__field">
        <label htmlFor="register-email">Email</label>
        <input
          id="register-email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="請輸入常用 Email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={errors.email ? 'register-email-error' : undefined}
        />
        {errors.email && (
          <p id="register-email-error" className="login-form__error">
            ⚠ {errors.email}
          </p>
        )}
      </div>

      <div className="login-form__field">
        <label htmlFor="register-display-name">暱稱</label>
        <input
          id="register-display-name"
          name="displayName"
          type="text"
          autoComplete="nickname"
          placeholder="請輸入你的暱稱"
          value={displayName}
          onChange={(event) => setDisplayName(event.target.value)}
          aria-invalid={errors.displayName ? true : undefined}
          aria-describedby={errors.displayName ? 'register-display-name-error' : undefined}
        />
        {errors.displayName && (
          <p id="register-display-name-error" className="login-form__error">
            ⚠ {errors.displayName}
          </p>
        )}
      </div>

      <div className="login-form__field">
        <label htmlFor="register-password">密碼</label>
        <input
          id="register-password"
          name="password"
          type="password"
          autoComplete="new-password"
          placeholder="至少 8 個字元"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          aria-invalid={errors.password ? true : undefined}
          aria-describedby={errors.password ? 'register-password-error' : undefined}
        />
        {errors.password && (
          <p id="register-password-error" className="login-form__error">
            ⚠ {errors.password}
          </p>
        )}
      </div>

      <div className="login-form__field">
        <label htmlFor="register-confirm-password">確認密碼</label>
        <input
          id="register-confirm-password"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          placeholder="再輸入一次密碼"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          aria-invalid={errors.confirmPassword ? true : undefined}
          aria-describedby={errors.confirmPassword ? 'register-confirm-password-error' : undefined}
        />
        {errors.confirmPassword && (
          <p id="register-confirm-password-error" className="login-form__error">
            ⚠ {errors.confirmPassword}
          </p>
        )}
      </div>

      <button type="submit" className="login-form__submit">
        立即註冊
      </button>

      <p className="login-form__register">
        已經有帳號了？
        <button type="button" className="login-form__switch" onClick={onSwitchToLogin}>
          返回登入
        </button>
      </p>
    </form>
  );
}
