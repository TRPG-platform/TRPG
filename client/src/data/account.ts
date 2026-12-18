import { useSyncExternalStore } from 'react';
import { dataSource } from './index';

// 目前使用者的帳號資料（account-auth「Account settings」，#105）。
// API 路徑依 account-auth design.md。mock 模式下資料存在記憶體，重新整理頁面就回到初始假資料。

export interface MyAccount {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  /** 帳號建立時間（ISO 8601），顯示成「2026-11-21 加入」。 */
  createdAt: string;
  /** 管理員才會在頭像選單看到「管理後台」（#256）。 */
  isAdmin: boolean;
}

/** 登入中的一台裝置（帳號安全的「登入中的裝置」）。 */
export interface AccountSession {
  id: string;
  /** 瀏覽器與系統，例如「Safari · iPhone」。 */
  device: string;
  lastSeenAt: string;
  isCurrent: boolean;
}

/** 刪除帳號時會受影響的房間：擔任 GM 的會結束，以玩家加入的會被移出。 */
export interface AccountRoom {
  id: string;
  title: string;
  role: 'gm' | 'pl';
}

/** 頭像限制：JPG、PNG、WebP，最大 5 MB。 */
export const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

/**
 * 假資料的目前密碼：改密碼時「目前密碼」要輸入這組才算正確。
 * TODO(account-auth 任務 2.3)：改由伺服器比對，前端不能知道正確答案。
 */
export const MOCK_CURRENT_PASSWORD = 'takoyaki123';

/** 帳號設定 API 回傳的錯誤（例如 400 目前密碼錯誤），訊息可以直接顯示給使用者。 */
export class AccountError extends Error {}

const INITIAL_MOCK_ACCOUNT: MyAccount = {
  id: 'sample-player',
  email: 'player@takoyaki.tw',
  displayName: '翎',
  avatarUrl: null,
  createdAt: '2026-11-21T08:00:00Z',
  isAdmin: true, // mock 模式可以直接看管理後台；要看一般帳號的選單改成 false
};

let mockAccount: MyAccount = { ...INITIAL_MOCK_ACCOUNT };

/** 假資料：登入中的裝置，第一台是目前這台。 */
const INITIAL_MOCK_SESSIONS: AccountSession[] = [
  { id: 'session-current', device: 'Chrome · Windows', lastSeenAt: '', isCurrent: true },
  {
    id: 'session-iphone',
    device: 'Safari · iPhone',
    lastSeenAt: '2026-12-03T13:40:00Z',
    isCurrent: false,
  },
  {
    id: 'session-mac',
    device: 'Chrome · macOS',
    lastSeenAt: '2026-11-28T02:15:00Z',
    isCurrent: false,
  },
];

let mockSessions: AccountSession[] = structuredClone(INITIAL_MOCK_SESSIONS);

/** 假資料：目前使用者在等待中或跑團中的房間。 */
const MOCK_ACTIVE_ROOMS: AccountRoom[] = [
  { id: 'A7F3K9', title: '夜行的圖書館', role: 'gm' },
  { id: 'Q2M8T4', title: '雪夜列車', role: 'pl' },
];

// ===== 讓導覽列頭像、帳號設定頁共用同一份資料，改了會一起更新 =====

let current: MyAccount | null = dataSource === 'mock' ? mockAccount : null;
let currentVersion = 0;
const listeners = new Set<() => void>();

function setCurrent(next: MyAccount | null): void {
  currentVersion += 1;
  current = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** 目前使用者的帳號資料；還沒載入（api 模式）時是 null。 */
export function useMyAccount(): MyAccount | null {
  return useSyncExternalStore(subscribe, () => current);
}

// ===== API =====

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const isForm = init.body instanceof FormData;
  const response = await fetch(path, {
    ...init,
    headers: isForm ? init.headers : { 'Content-Type': 'application/json', ...init.headers },
  });
  if (response.status === 400) {
    const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
    throw new AccountError(body?.error?.message ?? '輸入的資料不正確。');
  }
  if (!response.ok) {
    throw new Error(`${init.method ?? 'GET'} ${path} 失敗（HTTP ${response.status}）。`);
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

/**
 * 讀取目前使用者；api 模式下登入後（auth/session.ts）與進帳號設定頁時呼叫。
 * 讀取途中如果登出、換帳號或改了資料，就不拿這次的舊結果蓋掉新的。
 */
export async function loadMyAccount(signal?: AbortSignal): Promise<MyAccount> {
  if (dataSource === 'mock') return mockAccount;
  const version = currentVersion;
  const account = await request<MyAccount>('/api/v1/auth/me', { signal });
  if (version === currentVersion) setCurrent(account);
  return account;
}

/** 登出或換帳號時清掉上一個人的資料；mock 模式的假使用者要留著。 */
export function clearMyAccount(): void {
  if (dataSource === 'api') setCurrent(null);
}

/** 修改顯示名稱（1–20 個字，前端與伺服器都會檢查）。 */
export async function updateDisplayName(displayName: string): Promise<MyAccount> {
  if (dataSource === 'mock') {
    mockAccount = { ...mockAccount, displayName };
    setCurrent(mockAccount);
    return mockAccount;
  }
  const account = await request<MyAccount>('/api/v1/auth/me', {
    method: 'PATCH',
    body: JSON.stringify({ displayName }),
  });
  setCurrent(account);
  return account;
}

/** 上傳頭像。檔案格式與大小由呼叫端先檢查，伺服器會再檢查一次。 */
export async function uploadAvatar(file: File): Promise<MyAccount> {
  if (dataSource === 'mock') {
    if (mockAccount.avatarUrl) URL.revokeObjectURL(mockAccount.avatarUrl);
    mockAccount = { ...mockAccount, avatarUrl: URL.createObjectURL(file) };
    setCurrent(mockAccount);
    return mockAccount;
  }
  const body = new FormData();
  body.append('avatar', file);
  const account = await request<MyAccount>('/api/v1/auth/me/avatar', { method: 'PUT', body });
  setCurrent(account);
  return account;
}

/** 移除頭像，回到預設的人形圖示。 */
export async function removeAvatar(): Promise<MyAccount> {
  if (dataSource === 'mock') {
    if (mockAccount.avatarUrl) URL.revokeObjectURL(mockAccount.avatarUrl);
    mockAccount = { ...mockAccount, avatarUrl: null };
    setCurrent(mockAccount);
    return mockAccount;
  }
  const account = await request<MyAccount>('/api/v1/auth/me/avatar', { method: 'DELETE' });
  setCurrent(account);
  return account;
}

/** 等待中或跑團中、目前使用者擔任 GM 或以玩家加入的房間（刪除帳號彈窗用）。 */
export async function listMyActiveRooms(signal?: AbortSignal): Promise<AccountRoom[]> {
  if (dataSource === 'mock') return structuredClone(MOCK_ACTIVE_ROOMS);
  return request<AccountRoom[]>('/api/v1/auth/me/rooms', { signal });
}

/**
 * 修改密碼；目前密碼錯誤時丟出 AccountError「目前密碼錯誤」。
 * 成功後伺服器會登出這個使用者在其他裝置的登入，目前這個裝置不受影響。
 */
export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  if (dataSource === 'mock') {
    if (currentPassword !== MOCK_CURRENT_PASSWORD) throw new AccountError('目前密碼錯誤');
    // 和伺服器一樣：改密碼後只留目前這台
    mockSessions = mockSessions.filter((session) => session.isCurrent);
    return;
  }
  await request<void>('/api/v1/auth/me/password', {
    method: 'PUT',
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

/** 登入中的裝置，目前這台排第一，其他依最後使用時間由新到舊。 */
export async function listMySessions(signal?: AbortSignal): Promise<AccountSession[]> {
  if (dataSource === 'mock') return structuredClone(mockSessions);
  return request<AccountSession[]>('/api/v1/auth/me/sessions', { signal });
}

/** 登出某一台裝置（不能是目前這台；登出自己請用頭像選單的「登出」）。 */
export async function signOutSession(id: string): Promise<void> {
  if (dataSource === 'mock') {
    mockSessions = mockSessions.filter((session) => session.isCurrent || session.id !== id);
    return;
  }
  await request<void>(`/api/v1/auth/me/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/** 登出目前這台以外的所有裝置。 */
export async function signOutOtherSessions(): Promise<void> {
  if (dataSource === 'mock') {
    mockSessions = mockSessions.filter((session) => session.isCurrent);
    return;
  }
  await request<void>('/api/v1/auth/me/sessions?others=true', { method: 'DELETE' });
}

/** 刪除帳號。伺服器會連帶處理角色卡、劇本、房間與訊息（見 user-account 規格）。 */
export async function deleteMyAccount(): Promise<void> {
  if (dataSource === 'mock') {
    // 假登入不分帳號，下次「登入」時回到初始的假使用者
    if (mockAccount.avatarUrl) URL.revokeObjectURL(mockAccount.avatarUrl);
    mockAccount = { ...INITIAL_MOCK_ACCOUNT };
    mockSessions = structuredClone(INITIAL_MOCK_SESSIONS);
    setCurrent(mockAccount);
    return;
  }
  await request<void>('/api/v1/auth/me', { method: 'DELETE' });
  setCurrent(null);
}
