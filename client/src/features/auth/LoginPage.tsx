import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { returnPathFrom } from '../../auth/returnPath';
import { inviteRoomCode } from './inviteCode';
import LoginForm from './LoginForm';
import RegisterForm from './RegisterForm';
import './LoginPage.css';

/** 登入頁（Figma TV-4）。這頁不放導覽列。 */
export default function LoginPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [isRegistering, setIsRegistering] = useState(false);
  const inviteCode = inviteRoomCode(returnPathFrom(location.search));

  // 關閉：站內有上一頁就返回；直接打開網址進來（沒有上一頁）就回首頁。
  function closeLoginPage() {
    if (location.key === 'default') {
      navigate('/');
    } else {
      navigate(-1);
    }
  }

  return (
    <main className="login-page">
      <button
        type="button"
        className="login-page__close"
        aria-label="關閉登入頁"
        onClick={closeLoginPage}
      >
        ✕
      </button>

      <section className="login-page__intro" aria-labelledby="login-title">
        <p className="login-page__eyebrow">給冒險者的共享桌面</p>
        {/* TODO：「同一張案上」是否為「同一張桌上」，等設計組員確認 */}
        <h1 id="login-title" className="login-page__title">
          把大家的
          <br />
          故事放在同一張
          <br />
          案上。
        </h1>
        {/* TODO：Figma 原文有錯字，正式文案等設計組員確認 */}
        <p className="login-page__description">
          開一間遊戲房、放上地圖、選角色、擲骰子，筆記與骰子都在同一個地方，這裡專心讓冒險繼續。
        </p>
      </section>

      {/* 登入和註冊用同一張卡片切換（#61），不另開 /register 頁 */}
      <section className="login-page__panel" aria-label={isRegistering ? '註冊' : '登入'}>
        {/* 從邀請連結（/join/房號）被帶來登入時，說明為什麼會到這一頁 */}
        {inviteCode && (
          <div className="login-page__invite">
            <strong className="login-page__invite-title">你收到一份跑團邀請</strong>
            <p className="login-page__invite-text">登入或註冊後，就能加入房間 {inviteCode}。</p>
          </div>
        )}
        {isRegistering ? (
          <RegisterForm onSwitchToLogin={() => setIsRegistering(false)} />
        ) : (
          <LoginForm onSwitchToRegister={() => setIsRegistering(true)} />
        )}
      </section>
    </main>
  );
}
