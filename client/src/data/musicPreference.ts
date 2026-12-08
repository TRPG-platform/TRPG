import { useSyncExternalStore } from 'react';

// 「背景音樂」偏好（帳號設定頁的偏好設定，#105）。
// 和「減少動畫」一樣只存在這台瀏覽器（localStorage），也只控制遊戲外的頁面；遊戲內另有自己的控制。
// 預設開啟。背景音樂還沒選好，之後做播放器時用 useBackgroundMusicSetting() 判斷要不要播。

const STORAGE_KEY = 'takoyaki.backgroundMusic';
const listeners = new Set<() => void>();

function readStored(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

let isMusicOn = readStored();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** 遊戲外的背景音樂是否開啟。 */
export function useBackgroundMusicSetting(): boolean {
  return useSyncExternalStore(subscribe, () => isMusicOn);
}

export function setBackgroundMusicSetting(value: boolean): void {
  isMusicOn = value;
  try {
    localStorage.setItem(STORAGE_KEY, value ? 'on' : 'off');
  } catch {
    // localStorage 不能用時只在這次分頁內生效
  }
  listeners.forEach((listener) => listener());
}
