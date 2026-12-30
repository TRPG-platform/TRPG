import { useEffect, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { returnPathFrom } from '../../auth/returnPath';
import { signIn } from '../../auth/session';
import { dataSource } from '../../data';
import { registerAccount, requestVerificationCode } from '../../data/auth';
import { getEmailError } from './email';
import { focusFirstError } from './focusFirstError';
import { getPasswordError, PASSWORD_RULE_TEXT } from './password';
import PasswordInput from './PasswordInput';
import {
  isEmailTaken,
  MOCK_VERIFICATION_CODE,
  normalizeEmail,
  rememberRegisteredEmail,
} from './registerMock';

type Field = 'email' | 'displayName' | 'password' | 'confirmPassword' | 'code';
type Errors = Partial<Record<Field, string>>;

/** 每個欄位的 id，照畫面由上到下排；送出有錯時游標跳到第一個有錯的欄位。 */
const FIELD_IDS: Record<Field, string> = {
  email: 'register-email',
  displayName: 'register-display-name',
  password: 'register-password',
  confirmPassword: 'register-confirm-password',
  code: 'register-code',
};

// Email 就是帳號，不另外填帳號。
// TODO：account-auth 規格還是舊的（帳號 4–20 個字、密碼至少 8 個字元），要跟組員確認後更新。
const MAX_DISPLAY_NAME_LENGTH = 20;
const CODE_LENGTH = 6;
/** 按過「獲取驗證碼」後，要等幾秒才能重寄。 */
const RESEND_SECONDS = 60;

const ERROR_MESSAGES = {
  emailTaken: '此 Email 已被使用',
  displayName: '暱稱需為 1–20 個字',
  confirmPassword: '兩次密碼不一致',
  codeEmpty: '請輸入驗證碼',
  codeNotSent: '請先獲取驗證碼',
  codeEmailChanged: 'Email 已更改，請重新獲取驗證碼',
  codeWrong: '驗證碼不正確',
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
  const [code, setCode] = useState('');
  /** 驗證碼寄到哪個 Email；還沒寄過是空字串。 */
  const [codeSentTo, setCodeSentTo] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [errors, setErrors] = useState<Errors>({});
  const [serverError, setServerError] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const isCodeSent = codeSentTo !== '' && codeSentTo === normalizeEmail(email);
  // 改了 Email 就不用等，可以馬上寄到新的 Email
  const isWaitingResend = isCodeSent && secondsLeft > 0;

  useEffect(() => {
    if (secondsLeft === 0) return;
    const timer = window.setTimeout(() => setSecondsLeft(secondsLeft - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [secondsLeft]);

  function getAccountEmailError(): string | undefined {
    const emailError = getEmailError(email);
    if (emailError) return emailError;
    return dataSource === 'mock' && isEmailTaken(email) ? ERROR_MESSAGES.emailTaken : undefined;
  }

  function getCodeError(): string | undefined {
    if (codeSentTo === '') return ERROR_MESSAGES.codeNotSent;
    if (!isCodeSent) return ERROR_MESSAGES.codeEmailChanged;
    if (code.trim() === '') return ERROR_MESSAGES.codeEmpty;
    if (dataSource === 'api') return /^\d{6}$/.test(code.trim()) ? undefined : ERROR_MESSAGES.codeWrong;
    return code.trim() === MOCK_VERIFICATION_CODE ? undefined : ERROR_MESSAGES.codeWrong;
  }

  async function sendCode() {
    if (isSending) return;
    const emailError = getAccountEmailError();
    setErrors((previous) => ({ ...previous, email: emailError, code: undefined }));
    if (emailError) {
      document.getElementById(FIELD_IDS.email)?.focus();
      return;
    }

    setServerError('');
    setIsSending(true);
    try {
      if (dataSource === 'api') await requestVerificationCode(email.trim());
      setCode('');
      setCodeSentTo(normalizeEmail(email));
      setSecondsLeft(RESEND_SECONDS);
    } catch (error) { setServerError(error instanceof Error ? error.message : '無法取得驗證碼。'); }
    finally { setIsSending(false); }
  }

  function validate(): Errors {
    const nextErrors: Errors = {};
    const emailError = getAccountEmailError();
    if (emailError) {
      nextErrors.email = emailError;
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
    const codeError = getCodeError();
    if (codeError) {
      nextErrors.code = codeError;
    }
    return nextErrors;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // 用 <form> 的 onSubmit：在任一欄按 Enter 都等於按「註冊並登入」
    event.preventDefault();
    if (isSubmitting) return;
    setServerError('');

    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      // 規格：有錯時兩個密碼欄都清空
      setPassword('');
      setConfirmPassword('');
      focusFirstError(FIELD_IDS, nextErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      if (dataSource === 'api') await registerAccount({ email: email.trim(), displayName: displayName.trim(), password,
        passwordConfirm: confirmPassword, verificationCode: code.trim() });
      else rememberRegisteredEmail(email);
      // 和登入一樣，回到原本被擋下來的頁面（例如邀請連結）
      const returnPath = returnPathFrom(location.search);
      signIn();
      navigate(returnPath, { replace: true });
    } catch (error) { setServerError(error instanceof Error ? error.message : '註冊失敗。'); }
    finally { setIsSubmitting(false); }
  }

  return (
    <form className="login-form" onSubmit={(event) => { void handleSubmit(event); }} noValidate>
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
        <PasswordInput
          id="register-password"
          name="password"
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
        <PasswordInput
          id="register-confirm-password"
          name="confirmPassword"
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

      <div className="login-form__field">
        <label htmlFor="register-code">驗證碼</label>
        <div className="login-form__code">
          <input
            id="register-code"
            name="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={CODE_LENGTH}
            placeholder="請輸入驗證碼"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            aria-invalid={errors.code ? true : undefined}
            aria-describedby={errors.code ? 'register-code-error' : undefined}
          />
          <button
            type="button"
            className="login-form__code-button"
            onClick={() => { void sendCode(); }}
            disabled={isWaitingResend || isSending}
          >
            {isSending ? '處理中…' : isWaitingResend ? `${secondsLeft} 秒後可重寄` : '獲取驗證碼'}
          </button>
        </div>
        {errors.code && (
          <p id="register-code-error" className="login-form__error">
            ⚠ {errors.code}
          </p>
        )}
        <p className="login-form__code-notice" role="status">
          {isCodeSent && (dataSource === 'api'
            ? <>驗證碼已寄到 {codeSentTo}<br />請在 10 分鐘內輸入。沒收到的話，請檢查垃圾郵件。</>
            : `驗證碼已寄到 ${codeSentTo}（測試用，沒有真的寄信，請填 ${MOCK_VERIFICATION_CODE}）`)}
        </p>
      </div>

      {serverError && <p className="login-form__error" role="alert">{serverError}</p>}
      <button type="submit" className="login-form__submit" disabled={isSubmitting}>
        {isSubmitting ? '註冊中…' : '註冊並登入'}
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
