import { useSyncExternalStore } from 'react';
import { dataSource } from './index';

// 目前使用者的帳號資料（account-auth「Account settings」，#105）。
// API 路徑依 account-auth design.md。mock 模式下資料存在記憶體，重新整理頁面就回到初始假資料。

export interface MyAccount {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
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
};

let mockAccount: MyAccount = { ...INITIAL_MOCK_ACCOUNT };

// ===== 讓導覽列頭像、帳號設定頁共用同一份資料，改了會一起更新 =====

let current: MyAccount | null = dataSource === 'mock' ? mockAccount : null;
const listeners = new Set<() => void>();

function setCurrent(next: MyAccount | null): void {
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
    const body = (await response.json().catch(() => null)) as { message?: string } | null;
    throw new AccountError(body?.message ?? '輸入的資料不正確。');
  }
  if (!response.ok) {
    throw new Error(`${init.method ?? 'GET'} ${path} 失敗（HTTP ${response.status}）。`);
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

/** 讀取目前使用者；api 模式下第一次進帳號設定頁時呼叫。 */
export async function loadMyAccount(signal?: AbortSignal): Promise<MyAccount> {
  if (dataSource === 'mock') return mockAccount;
  const account = await request<MyAccount>('/api/auth/me', { signal });
  setCurrent(account);
  return account;
}

/** 修改顯示名稱（1–20 個字，前端與伺服器都會檢查）。 */
export async function updateDisplayName(displayName: string): Promise<MyAccount> {
  if (dataSource === 'mock') {
    mockAccount = { ...mockAccount, displayName };
    setCurrent(mockAccount);
    return mockAccount;
  }
  const account = await request<MyAccount>('/api/users/me', {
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
  const account = await request<MyAccount>('/api/users/me/avatar', { method: 'PUT', body });
  setCurrent(account);
  return account;
}

/** 修改密碼；目前密碼錯誤時丟出 AccountError「目前密碼錯誤」。 */
export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  if (dataSource === 'mock') {
    if (currentPassword !== MOCK_CURRENT_PASSWORD) throw new AccountError('目前密碼錯誤');
    return;
  }
  await request<void>('/api/users/me/password', {
    method: 'PUT',
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

/** 刪除帳號。伺服器會連帶處理角色卡、劇本、房間與訊息（見 user-account 規格）。 */
export async function deleteMyAccount(): Promise<void> {
  if (dataSource === 'mock') {
    // 假登入不分帳號，下次「登入」時回到初始的假使用者
    if (mockAccount.avatarUrl) URL.revokeObjectURL(mockAccount.avatarUrl);
    mockAccount = { ...INITIAL_MOCK_ACCOUNT };
    setCurrent(mockAccount);
    return;
  }
  await request<void>('/api/users/me', { method: 'DELETE' });
  setCurrent(null);
}
