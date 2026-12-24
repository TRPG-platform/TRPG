import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { PasswordResetError, resetPassword } from '../../data/passwordReset';
import { getPasswordError, PASSWORD_RULE_TEXT } from '../auth/password';
import PasswordInput from '../auth/PasswordInput';
// 眼睛按鈕的樣式在登入頁的 CSS（PasswordInput 登入、註冊共用）
import '../auth/LoginPage.css';

type Errors = { password?: string; passwordConfirm?: string };

/**
 * 設定新密碼表單：重設信裡的連結是 /forgot-password?token=…，
 * 有 token 時忘記密碼頁改顯示這個表單（這頁本來就不用登入）。
 */
export default function ResetPasswordForm({ token }: { token: string }) {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [serverError, setServerError] = useState('');
  const [isLinkInvalid, setIsLinkInvalid] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isDone, setIsDone] = useState(false);

  function validate(): Errors {
    const next: Errors = {};
    const passwordError = getPasswordError(password);
    if (passwordError) next.password = passwordError;
    if (passwordConfirm === '') next.passwordConfirm = '請再輸入一次密碼';
    else if (passwordConfirm !== password) next.passwordConfirm = '兩次輸入的密碼不一樣';
    return next;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    // 改好了：按鈕是「前往登入」，用新密碼重新登入
    if (isDone) {
      navigate('/login', { replace: true });
      return;
    }
    if (isSending) return;

    const nextErrors = validate();
    setErrors(nextErrors);
    setServerError('');
    if (nextErrors.password || nextErrors.passwordConfirm) return;

    setIsSending(true);
    try {
      await resetPassword({ resetToken: token, password, passwordConfirm });
      setIsDone(true);
    } catch (error) {
      if (error instanceof PasswordResetError && error.code === 'reset-link-invalid') {
        setIsLinkInvalid(true);
      } else if (error instanceof PasswordResetError && Object.keys(error.fields).length > 0) {
        setErrors(error.fields);
      } else {
        setServerError(error instanceof Error ? error.message : '設定失敗，請稍後再試。');
      }
    } finally {
      setIsSending(false);
    }
  }

  // 連結過期、用過或亂打：請他重新申請
  if (isLinkInvalid) {
    return (
      <div className="forgot-form">
        <p className="forgot-form__notice-main" role="alert">
          這個重設連結已經失效（超過 1 小時，或已經用過）。
        </p>
        <Link
          to="/forgot-password"
          replace
          className="forgot-form__submit forgot-form__link-button"
        >
          重新申請重設連結
        </Link>
      </div>
    );
  }

  return (
    <>
      {!isDone && (
        <p className="forgot-page__lead">
          請輸入新密碼。設定完成後，所有裝置都會登出，請用新密碼重新登入。
        </p>
      )}
      <form className="forgot-form" onSubmit={handleSubmit} noValidate>
        {!isDone && (
          <>
            <div className="forgot-form__field">
              <label htmlFor="reset-password">新密碼</label>
              <PasswordInput
                id="reset-password"
                name="password"
                autoComplete="new-password"
                placeholder={PASSWORD_RULE_TEXT}
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setErrors((previous) => ({ ...previous, password: undefined }));
                }}
                aria-invalid={errors.password ? true : undefined}
                aria-describedby={errors.password ? 'reset-password-error' : undefined}
              />
              {errors.password && (
                <p id="reset-password-error" className="forgot-form__error">
                  ⚠ {errors.password}
                </p>
              )}
            </div>

            <div className="forgot-form__field">
              <label htmlFor="reset-password-confirm">確認新密碼</label>
              <PasswordInput
                id="reset-password-confirm"
                name="passwordConfirm"
                autoComplete="new-password"
                placeholder="再輸入一次新密碼"
                value={passwordConfirm}
                onChange={(event) => {
                  setPasswordConfirm(event.target.value);
                  setErrors((previous) => ({ ...previous, passwordConfirm: undefined }));
                }}
                aria-invalid={errors.passwordConfirm ? true : undefined}
                aria-describedby={
                  errors.passwordConfirm ? 'reset-password-confirm-error' : undefined
                }
              />
              {errors.passwordConfirm && (
                <p id="reset-password-confirm-error" className="forgot-form__error">
                  ⚠ {errors.passwordConfirm}
                </p>
              )}
            </div>
          </>
        )}

        {serverError && (
          <p className="forgot-form__error" role="alert">
            ⚠ {serverError}
          </p>
        )}

        <div className="forgot-form__notice" role="status">
          {isDone && <p className="forgot-form__notice-main">密碼已更新，請用新密碼重新登入。</p>}
        </div>

        <button type="submit" className="forgot-form__submit" disabled={isSending}>
          {isDone ? '前往登入' : isSending ? '設定中…' : '設定新密碼'}
        </button>
      </form>
    </>
  );
}
