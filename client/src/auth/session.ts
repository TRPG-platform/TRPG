import { useSyncExternalStore } from 'react';
import { resolveDataSource } from '../data/config';
import { clearMyAccount, loadMyAccount } from '../data/account';
import { hasSession, logout } from '../data/auth';
import { isTeamPreview } from '../features/team-preview/previewMode';

// 登入狀態（app-shell「Login redirect for protected pages」，票 #10）。
// api 模式用 GET /api/v1/auth/me 確認登入；mock 模式是假的登入狀態。
//
// mock 模式的切換方式（會記在 localStorage，重新整理後仍有效）：
//   網址加 ?auth=out → 變成未登入；加 ?auth=in → 變成已登入
// 預設是已登入，免得大家開發各自頁面時一直被導去登入頁。

const STORAGE_KEY = 'takoyaki.fakeSignedIn';
// 測試網站的預覽模式用假的登入狀態（只在測試網站分支）
const isApi = !isTeamPreview && resolveDataSource(import.meta.env.VITE_DATA_SOURCE) === 'api';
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
  sessionLapsed = false;
  expiredNoticeOpen = false;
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

// 登入過期：操作到一半 session 失效時，任何 /api/ 請求都會回 401。
// 這裡在全站的 fetch 統一攔截，記下「登入已失效」並打開提示框（RequireAuth 顯示）；
// 使用者按「重新登入」才帶去登入頁，途中會經過各頁的未儲存提醒，不會直接丟掉編輯內容。
// 各頁面和資料存取層不用另外處理。
// 登入 API 的 401 是「帳號或密碼錯誤」，不算登入過期。
const LOGIN_API_PATH = '/api/v1/auth/login';
let sessionLapsed = false;
let expiredNoticeOpen = false;

function markSessionLapsed(): void {
  if (sessionLapsed && expiredNoticeOpen) return;
  sessionLapsed = true;
  expiredNoticeOpen = true;
  listeners.forEach((listener) => listener());
}

/** 登入過期提示框是否要顯示。 */
export function useExpiredNoticeOpen(): boolean {
  return useSyncExternalStore(subscribe, () => expiredNoticeOpen);
}

/** 關掉提示框（選擇留在這頁）；之後再收到 401 會重新打開。 */
export function closeExpiredNotice(): void {
  expiredNoticeOpen = false;
  listeners.forEach((listener) => listener());
}

/** 已到登入頁：登入已失效的話，這時才改成未登入。 */
export function finishLapsedSession(): void {
  if (sessionLapsed) setSignedIn(false);
}

function isSessionRejected(input: RequestInfo | URL, response: Response): boolean {
  if (response.status !== 401) return false;
  const href = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const url = new URL(href, window.location.origin);
  return url.origin === window.location.origin && url.pathname.startsWith('/api/')
    && url.pathname !== LOGIN_API_PATH;
}

if (isApi) {
  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const response = await nativeFetch(input, init);
    // 只在目前是登入狀態時處理，啟動時確認登入（/auth/me）回 401 不會重複觸發
    if (signedIn && isSessionRejected(input, response)) markSessionLapsed();
    return response;
  };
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
