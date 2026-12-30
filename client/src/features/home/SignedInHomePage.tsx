import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router';
import TopNav from '../../components/TopNav';
import { useFitToScreen } from '../../components/useFitToScreen';
import LobbyNotice from '../room-lobby/components/LobbyNotice';
import HomeMusicToggle from './HomeMusicToggle';
import RecruitingSection from './RecruitingSection';
import SignedInHero from './SignedInHero';
import './SignedInHomePage.css';

/** 登入後首頁（#19，Figma TV-2）：導覽列＋精簡主視覺＋近期開團；右上角贊助圖示左邊有背景音樂開關。 */
export default function SignedInHomePage() {
  const navigate = useNavigate();
  const fitRef = useFitToScreen<HTMLDivElement>();
  // 從其他頁帶回來的提示，例如被 GM 踢出房間；顯示後清掉，重新整理不會再出現
  const { state } = useLocation() as { state: { notice?: string } | null };
  const clearNotice = useCallback(() => { void navigate('/', { replace: true, state: null }); }, [navigate]);
  return (
    <div ref={fitRef} className="signed-in-home">
      <TopNav current="home" />
      <HomeMusicToggle />
      <main>
        <SignedInHero />
        <RecruitingSection />
      </main>
      <LobbyNotice message={state?.notice ?? null} onDismiss={clearNotice} durationMs={6000} />
    </div>
  );
}
