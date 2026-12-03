import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { signIn } from '../../auth/session';
import { getEmailError } from './email';
import { getPasswordError, PASSWORD_RULE_TEXT } from './password';
import { isEmailTaken, rememberRegisteredEmail } from './registerMock';

type Field = 'email' | 'displayName' | 'password' | 'confirmPassword';
type Errors = Partial<Record<Field, string>>;

// Email 就是帳號，不另外填帳號。
// TODO：account-auth 規格還是舊的（帳號 4–20 個字、密碼至少 8 個字元），要跟組員確認後更新。
const MAX_DISPLAY_NAME_LENGTH = 20;

const ERROR_MESSAGES = {
  emailTaken: '此 Email 已被使用',
  displayName: '暱稱需為 1–20 個字',
  confirmPassword: '兩次密碼不一致',
} as const;

interface RegisterFormProps {
  /** 點「返回登入」時切回登入表單。 */
  onSwitchToLogin: () => void;
}

/** 註冊表單（#61）。跟登入表單放在同一張卡片裡切換；目前只做畫面和假註冊。 */
export default function RegisterForm({ onSwitchToLogin }: RegisterFormProps) {
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const navigate = useNavigate();

  function validate(): Errors {
    const nextErrors: Errors = {};
    const emailError = getEmailError(email);
    if (emailError) {
      nextErrors.email = emailError;
    } else if (isEmailTaken(email)) {
      nextErrors.email = ERROR_MESSAGES.emailTaken;
    }
    // 用 Array.from 算字數，表情符號之類的字才不會被算成兩個
    const nameLength = Array.from(displayName.trim()).length;
    if (nameLength < 1 || nameLength > MAX_DISPLAY_NAME_LENGTH) {
      nextErrors.displayName = ERROR_MESSAGES.displayName;
    }
    const passwordError = getPasswordError(password);
    if (passwordError) {
      nextErrors.password = passwordError;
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
    rememberRegisteredEmail(email);
    signIn();
    navigate('/', { replace: true });
  }

  return (
    <form className="login-form" onSubmit={handleSubmit} noValidate>
      <p className="login-form__heading">建立新帳號</p>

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
          placeholder={PASSWORD_RULE_TEXT}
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
