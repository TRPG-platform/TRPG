import { useSyncExternalStore } from 'react';

// 「背景音樂」偏好（帳號設定頁的偏好設定，#105）。
// 和「減少動畫」一樣只存在這台瀏覽器（localStorage），也只控制遊戲外的頁面；遊戲內另有自己的控制。
// 開關預設開啟；音量 0–100，預設 30。

const STORAGE_KEY = 'takoyaki.backgroundMusic';
const VOLUME_STORAGE_KEY = 'takoyaki.backgroundMusicVolume';
export const DEFAULT_MUSIC_VOLUME = 30;
const listeners = new Set<() => void>();

function readStored(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

/** 存的值不是 0–100 的整數（沒存過、被改壞）時用預設音量。 */
function readStoredVolume(): number {
  try {
    const stored = localStorage.getItem(VOLUME_STORAGE_KEY);
    const value = stored === null ? NaN : Number(stored);
    return Number.isInteger(value) && value >= 0 && value <= 100 ? value : DEFAULT_MUSIC_VOLUME;
  } catch {
    return DEFAULT_MUSIC_VOLUME;
  }
}

let isMusicOn = readStored();
let musicVolume = readStoredVolume();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // localStorage 不能用時只在這次分頁內生效
  }
  listeners.forEach((listener) => listener());
}

/** 遊戲外的背景音樂是否開啟。 */
export function useBackgroundMusicSetting(): boolean {
  return useSyncExternalStore(subscribe, () => isMusicOn);
}

export function setBackgroundMusicSetting(value: boolean): void {
  isMusicOn = value;
  store(STORAGE_KEY, value ? 'on' : 'off');
}

/** 遊戲外的背景音樂音量，0–100。 */
export function useBackgroundMusicVolume(): number {
  return useSyncExternalStore(subscribe, () => musicVolume);
}

export function setBackgroundMusicVolume(value: number): void {
  musicVolume = Math.min(100, Math.max(0, Math.round(value)));
  store(VOLUME_STORAGE_KEY, String(musicVolume));
}
