import { setBackgroundMusicSetting, useBackgroundMusicSetting } from '../../data/musicPreference';
import './HomeMusicToggle.css';

/**
 * 首頁右上角的背景音樂開關：未登入在「登入」左邊，登入後在贊助圖示左邊。
 * 和帳號設定「背景音樂」是同一個設定（存在這台瀏覽器），按下去開／關，圖示在音量和靜音之間切換。
 */
export default function HomeMusicToggle() {
  const isMusicOn = useBackgroundMusicSetting();

  return (
    <button
      type="button"
      className="home-music-toggle"
      aria-label={isMusicOn ? '關閉背景音樂' : '開啟背景音樂'}
      title={isMusicOn ? '關閉背景音樂' : '開啟背景音樂'}
      onClick={() => setBackgroundMusicSetting(!isMusicOn)}
    >
      <svg
        viewBox="0 0 24 24"
        width="24"
        height="24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
        {isMusicOn ? (
          <>
            <path d="M15.5 9a4 4 0 0 1 0 6" />
            <path d="M18.5 6.5a7.5 7.5 0 0 1 0 11" />
          </>
        ) : (
          <path d="M16 9.5l5 5M21 9.5l-5 5" />
        )}
      </svg>
    </button>
  );
}
