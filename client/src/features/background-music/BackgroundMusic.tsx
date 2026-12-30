import { useEffect, useSyncExternalStore } from 'react';
import { useBackgroundMusicSetting, useBackgroundMusicVolume } from '../../data/musicPreference';
import { setBackgroundMusicPlaying, setPlayerVolume } from './backgroundMusicPlayer';

// 遊戲外頁面的背景音樂（#105）：帳號設定的「背景音樂」開著、不在遊戲畫面、分頁在前景時才播。
// 遊戲畫面（GM／PL）另有自己的音樂控制，這裡一律不播。

/** 遊戲畫面的網址：正式遊戲房和假資料預覽。 */
const GAME_SCREEN_PATHS = [/^\/rooms\/[^/]+\/game\/?$/, /^\/preview\/game-room\//];

function isGameScreen(pathname: string): boolean {
  return GAME_SCREEN_PATHS.some((pattern) => pattern.test(pathname));
}

function subscribeVisibility(listener: () => void) {
  document.addEventListener('visibilitychange', listener);
  return () => document.removeEventListener('visibilitychange', listener);
}

export default function BackgroundMusic({ pathname }: { pathname: string }) {
  const isMusicOn = useBackgroundMusicSetting();
  const volume = useBackgroundMusicVolume();
  const isVisible = useSyncExternalStore(subscribeVisibility, () => !document.hidden);
  const shouldPlay = isMusicOn && isVisible && !isGameScreen(pathname);

  // 先套用音量再決定播放，第一次開始播放就用使用者設定的音量
  useEffect(() => {
    setPlayerVolume(volume / 100);
  }, [volume]);

  useEffect(() => {
    setBackgroundMusicPlaying(shouldPlay);
  }, [shouldPlay]);

  return null;
}
