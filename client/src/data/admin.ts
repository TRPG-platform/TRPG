import {
  ADMIN_INACTIVE_DAYS,
  ADMIN_PAGE_SIZE,
  type AdminActionInput,
  type AdminLogEntry,
  type AdminPage,
  type AdminRoom,
  type AdminUser,
} from '@takoyaki/shared';
import { errorMessage } from './characterApi';
import { dataSource, readData } from './index';
import { mockAdminLogs, mockAdminRooms, mockAdminUsers } from './mock';

// 管理後台（docs/spectra/changes/admin-console/，#256）。
// 只有管理員能呼叫，真正的權限由後端檢查。mock 模式的停權、下架只改記憶體，重新整理就回到初始假資料。

let users = structuredClone(mockAdminUsers);
let rooms = structuredClone(mockAdminRooms);
let logs = structuredClone(mockAdminLogs);

const DAY_MS = 24 * 60 * 60 * 1000;

function slice<T>(items: T[], page: number): AdminPage<T> {
  const start = (page - 1) * ADMIN_PAGE_SIZE;
  return {
    items: structuredClone(items.slice(start, start + ADMIN_PAGE_SIZE)),
    page,
    pageSize: ADMIN_PAGE_SIZE,
    total: items.length,
  };
}

/** 搜尋使用者（Email 或顯示名稱，不分大小寫），註冊時間新到舊。 */
export function listAdminUsers(query: string, page: number, signal?: AbortSignal): Promise<AdminPage<AdminUser>> {
  const params = new URLSearchParams({ page: String(page) });
  if (query.trim()) params.set('q', query.trim());
  return readData(
    `/api/v1/admin/users?${params.toString()}`,
    () => {
      const q = query.trim().toLowerCase();
      return slice(
        users.filter((user) => !q || `${user.email}\n${user.displayName}`.toLowerCase().includes(q)),
        page,
      );
    },
    signal,
  );
}

/** 等待中和跑團中的房間，最後活動最舊的在前；onlyInactive 只列超過 30 天沒有活動的。 */
export function listAdminRooms(onlyInactive: boolean, page: number, signal?: AbortSignal): Promise<AdminPage<AdminRoom>> {
  const params = new URLSearchParams({ page: String(page) });
  if (onlyInactive) params.set('inactive', String(ADMIN_INACTIVE_DAYS));
  return readData(
    `/api/v1/admin/rooms?${params.toString()}`,
    () => {
      const limit = Date.now() - ADMIN_INACTIVE_DAYS * DAY_MS;
      return slice(
        rooms
          .filter((room) => !onlyInactive || Date.parse(room.lastActivityAt) < limit)
          .sort((a, b) => a.lastActivityAt.localeCompare(b.lastActivityAt)),
        page,
      );
    },
    signal,
  );
}

/** 操作紀錄，新到舊。 */
export function listAdminLogs(page: number, signal?: AbortSignal): Promise<AdminPage<AdminLogEntry>> {
  return readData(`/api/v1/admin/logs?page=${page}`, () => slice(logs, page), signal);
}

async function post(path: string, reason: string, fallback: string): Promise<void> {
  const body: AdminActionInput = { reason };
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(await errorMessage(response, fallback));
}

function addMockLog(action: AdminLogEntry['action'], targetLabel: string, reason: string): void {
  logs = [
    {
      id: String(logs.length + 1),
      adminDisplayName: '翎',
      action,
      targetLabel,
      reason: reason.trim(),
      createdAt: new Date().toISOString(),
    },
    ...logs,
  ];
}

/** 停權：這個人所有裝置立刻登出，之後不能登入。失敗時丟出的訊息可以直接顯示。 */
export async function suspendUser(user: AdminUser, reason: string): Promise<void> {
  if (dataSource === 'mock') {
    users = users.map((item) => (item.id === user.id ? { ...item, suspendedAt: new Date().toISOString(), lastActiveAt: null } : item));
    addMockLog('suspend_user', user.email, reason);
    return;
  }
  await post(`/api/v1/admin/users/${encodeURIComponent(user.id)}/suspend`, reason, '停權失敗，請再試一次。');
}

/** 解除停權：之後可以再登入。 */
export async function unsuspendUser(user: AdminUser, reason: string): Promise<void> {
  if (dataSource === 'mock') {
    users = users.map((item) => (item.id === user.id ? { ...item, suspendedAt: null } : item));
    addMockLog('unsuspend_user', user.email, reason);
    return;
  }
  await post(`/api/v1/admin/users/${encodeURIComponent(user.id)}/unsuspend`, reason, '解除停權失敗，請再試一次。');
}

/** 下架：和 GM 解散一樣結束房間，GM 進房時會看到原因。 */
export async function hideRoom(room: AdminRoom, reason: string): Promise<void> {
  if (dataSource === 'mock') {
    rooms = rooms.filter((item) => item.roomCode !== room.roomCode);
    addMockLog('hide_room', room.roomCode, reason);
    return;
  }
  await post(`/api/v1/admin/rooms/${encodeURIComponent(room.roomCode)}/hide`, reason, '下架失敗，請再試一次。');
}
