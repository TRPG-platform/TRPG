import { useEffect, useState } from 'react';
import TopNav from '../../components/TopNav';
import { useFitToScreen } from '../../components/useFitToScreen';
import { loadMyAccount, useMyAccount } from '../../data/account';
import DeleteAccountSection from './DeleteAccountSection';
import SecuritySection from './SecuritySection';
import PreferencesSection from './PreferencesSection';
import ProfileSection from './ProfileSection';
import './AccountSettingsPage.css';

/**
 * 帳號設定頁（account-auth「Account settings」，#105）。
 * 沿用登入頁的卡片樣式，四個區塊排成兩欄兩排：個人資料、帳號安全、偏好設定、刪除帳號。
 */
export default function AccountSettingsPage() {
  const account = useMyAccount();
  const fitRef = useFitToScreen<HTMLDivElement>();
  const [loadError, setLoadError] = useState('');

  // api 模式下第一次進來時向伺服器讀取；mock 模式下資料已經在記憶體裡
  useEffect(() => {
    if (account) return;
    const controller = new AbortController();
    loadMyAccount(controller.signal).catch((error: unknown) => {
      if (!controller.signal.aborted) {
        setLoadError(error instanceof Error ? error.message : '讀取帳號資料失敗。');
      }
    });
    return () => controller.abort();
  }, [account]);

  return (
    <div ref={fitRef} className="account">
      <TopNav />
      <main className="account__layout">
        <h1>帳號設定</h1>
        {account ? (
          // 一個畫面放得下：上排個人資料、帳號安全，下排偏好設定、刪除帳號；窄螢幕改成一欄
          <div className="account__grid">
            <ProfileSection account={account} />
            <SecuritySection email={account.email} />
            <PreferencesSection />
            <DeleteAccountSection email={account.email} />
          </div>
        ) : (
          <p role="status" className="account__status">
            {loadError || '讀取中…'}
          </p>
        )}
      </main>
    </div>
  );
}
