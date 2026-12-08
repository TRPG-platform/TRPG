import { useSyncExternalStore } from 'react';

// 「減少動畫」偏好（帳號設定頁的偏好設定，#105）。
// 只存在這台瀏覽器（localStorage），不跟著帳號存：同一個人在手機和電腦上的需求可能不同。
//
// 只控制遊戲外的頁面（翻頁、噴金幣等）；遊戲畫面（.game-room）內另有自己的動畫開關，不看這個設定。
// 開啟時在 <html> 加上 data-reduce-motion，global.css 會讓遊戲外的 CSS 動畫瞬間結束。
// 遊戲外用 JS 做的動畫請改用 isMotionReduced() 判斷，不要只看 prefers-reduced-motion。

const STORAGE_KEY = 'takoyaki.reduceMotion';
const ATTRIBUTE = 'data-reduce-motion';
const SYSTEM_QUERY = '(prefers-reduced-motion: reduce)';
const listeners = new Set<() => void>();

function readStored(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

let isReducedBySetting = readStored();

function applyAttribute(): void {
  document.documentElement.toggleAttribute(ATTRIBUTE, isReducedBySetting);
}

// 一載入就套用，所有頁面（不只帳號設定頁）都會生效
applyAttribute();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** 帳號設定頁的「減少動畫」開關是否開啟。 */
export function useReduceMotionSetting(): boolean {
  return useSyncExternalStore(subscribe, () => isReducedBySetting);
}

export function setReduceMotionSetting(value: boolean): void {
  isReducedBySetting = value;
  try {
    localStorage.setItem(STORAGE_KEY, String(value));
  } catch {
    // localStorage 不能用時只在這次分頁內生效
  }
  applyAttribute();
  listeners.forEach((listener) => listener());
}

/** 使用者的系統是否開了「減少動態效果」。 */
export function isSystemMotionReduced(): boolean {
  return window.matchMedia(SYSTEM_QUERY).matches;
}

/** 遊戲外要不要省略動畫：系統設定或網站的「減少動畫」任一個開啟就省略。遊戲內不要用這個。 */
export function isMotionReduced(): boolean {
  return isReducedBySetting || isSystemMotionReduced();
}
