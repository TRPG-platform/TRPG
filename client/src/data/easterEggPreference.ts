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

function notify(): void {
  listeners.forEach((listener) => listener());
}

// 同一個瀏覽器的別的分頁改了開關，這個分頁不用重新整理就跟著變（key 是 null 代表整個清空）
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    isEasterEggOn = readStored();
    notify();
  });
}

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
  notify();
}
