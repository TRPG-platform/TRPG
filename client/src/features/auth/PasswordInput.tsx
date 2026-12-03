import { useState, type InputHTMLAttributes } from 'react';

type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>;

/** 密碼輸入框，右邊有眼睛：睜眼看得到密碼，閉眼（有斜線）看不到。登入、註冊共用。 */
export default function PasswordInput(props: PasswordInputProps) {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <div className="login-form__password">
      <input {...props} type={isVisible ? 'text' : 'password'} />
      <button
        type="button"
        className="login-form__eye"
        aria-label={isVisible ? '隱藏密碼' : '顯示密碼'}
        aria-controls={props.id}
        onClick={() => setIsVisible(!isVisible)}
      >
        <svg
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
          {!isVisible && <path d="M4 4l16 16" />}
        </svg>
      </button>
    </div>
  );
}
