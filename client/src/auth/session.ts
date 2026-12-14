import { useSyncExternalStore } from 'react';
import { resolveDataSource } from '../data/config';
import { clearMyAccount, loadMyAccount } from '../data/account';
import { hasSession, logout } from '../data/auth';

// 登入狀態（app-shell「Login redirect for protected pages」，票 #10）。
// api 模式用 GET /api/v1/auth/me 確認登入；mock 模式是假的登入狀態。
//
// mock 模式的切換方式（會記在 localStorage，重新整理後仍有效）：
//   網址加 ?auth=out → 變成未登入；加 ?auth=in → 變成已登入
// 預設是已登入，免得大家開發各自頁面時一直被導去登入頁。

const STORAGE_KEY = 'takoyaki.fakeSignedIn';
const isApi = resolveDataSource(import.meta.env.VITE_DATA_SOURCE) === 'api';
const listeners = new Set<() => void>();

function readStored(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

function applyUrlSwitch(): void {
  const value = new URLSearchParams(window.location.search).get('auth');
  if (value === 'in' || value === 'out') {
    try {
      localStorage.setItem(STORAGE_KEY, String(value === 'in'));
    } catch {
      // localStorage 不能用時只在這次分頁內生效
    }
    signedIn = value === 'in';
  }
}

let signedIn = isApi ? false : readStored();
let sessionReady = !isApi;
let sessionVersion = 0;
if (!isApi) applyUrlSwitch();

function setSignedIn(value: boolean): void {
  sessionVersion += 1;
  signedIn = value;
  if (!isApi) {
    try { localStorage.setItem(STORAGE_KEY, String(value)); }
    catch { /* 本次分頁仍可使用 */ }
  }
  listeners.forEach((listener) => listener());
  // 先清掉上一個人的資料，再讀現在登入的人
  clearMyAccount();
  if (value) loadAccountForNav();
}

// 導覽列頭像要用的帳號資料；讀不到就先顯示預設圖示，不影響登入
function loadAccountForNav(): void {
  if (isApi) void loadMyAccount().catch(() => {});
}

if (isApi) {
  const version = sessionVersion;
  void hasSession().then((value) => {
    if (sessionVersion !== version) return;
    signedIn = value;
    if (value) loadAccountForNav();
  })
    .catch(() => { if (sessionVersion === version) signedIn = false; })
    .finally(() => { sessionReady = true; listeners.forEach((listener) => listener()); });
}

/** 登入成功後呼叫（#17 登入頁接上）。 */
export function signIn(): void {
  setSignedIn(true);
}

/** 登出（導覽列頭像選單）。 */
export async function signOut(): Promise<void> {
  if (isApi) await logout();
  setSignedIn(false);
}

/** 帳號已刪除且伺服器已撤銷 session 時，清除畫面的登入狀態。 */
export function clearDeletedAccountSession(): void {
  setSignedIn(false);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** 目前是否已登入；狀態改變時元件會重新渲染。 */
export function useSignedIn(): boolean {
  return useSyncExternalStore(subscribe, () => signedIn);
}

export function useSessionReady(): boolean {
  return useSyncExternalStore(subscribe, () => sessionReady);
}

/** 登入頁網址；`from` 是登入後要回去的頁面。 */
export function loginPath(from?: string): string {
  return from ? `/login?redirect=${encodeURIComponent(from)}` : '/login';
}

/**
 * 登入成功後要去的頁面：讀登入頁網址的 ?redirect=，沒有或不合法時回首頁。
 * 只接受站內路徑，避免被拿來導到外部網站。
 */
export function redirectAfterLogin(search: string): string {
  const target = new URLSearchParams(search).get('redirect');
  return target && target.startsWith('/') && !target.startsWith('//') ? target : '/';
}
