import { useSyncExternalStore } from 'react';

// 「閒置彩蛋」偏好（帳號設定頁的偏好設定；只在測試網站分支 codex/team-integration-1214，不進 dev）。
// 和「背景音樂」一樣只存在這台瀏覽器（localStorage），預設開啟。

const STORAGE_KEY = 'takoyaki.easterEgg';
const listeners = new Set<() => void>();

function readStored(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

let isEasterEggOn = readStored();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** 閒置彩蛋是否開啟。 */
export function getEasterEggSetting(): boolean {
  return isEasterEggOn;
}

export function useEasterEggSetting(): boolean {
  return useSyncExternalStore(subscribe, getEasterEggSetting);
}

export function setEasterEggSetting(value: boolean): void {
  isEasterEggOn = value;
  try {
    localStorage.setItem(STORAGE_KEY, value ? 'on' : 'off');
  } catch {
    // localStorage 不能用時只在這次分頁內生效
  }
  listeners.forEach((listener) => listener());
}
