// 管理後台（docs/spectra/changes/admin-console，#256）的共用型別。
// API 一律在 /api/v1/admin 底下，只有管理員可以呼叫。

/** 管理後台每頁 20 筆。 */
export const ADMIN_PAGE_SIZE = 20;
/** 停權、解除停權、下架的原因：去掉前後空白後 1–200 字。 */
export const ADMIN_REASON_MAX_LENGTH = 200;
/** 房間列表的「只看超過 30 天沒有活動」。 */
export const ADMIN_INACTIVE_DAYS = 30;

/** 分頁的列表。 */
export interface AdminPage<T> {
  items: T[];
  /** 從 1 開始。 */
  page: number;
  pageSize: number;
  total: number;
}

/** `GET /api/v1/admin/users` 的一筆。 */
export interface AdminUser {
  id: string;
  email: string;
  displayName: string;
  /** ISO 8601，註冊時間。 */
  createdAt: string;
  /** 最新一次使用登入的時間；沒有登入中的裝置時是 null。 */
  lastActiveAt: string | null;
  isAdmin: boolean;
  /** 停權時間；沒有停權時是 null。 */
  suspendedAt: string | null;
}

/** `GET /api/v1/admin/rooms` 的一筆：等待中或跑團中、沒有下架的房間。 */
export interface AdminRoom {
  roomCode: string;
  /** 劇本已刪除時是 null。 */
  scriptTitle: string | null;
  /** 帳號已刪除時是「已刪除的使用者」。 */
  gmDisplayName: string;
  status: 'waiting' | 'playing';
  /** 玩家人數，不含 GM。 */
  memberCount: number;
  maxPlayers: number;
  createdAt: string;
  /** 建立、最新訊息、最新擲骰、最新加入的成員中最晚的時間。 */
  lastActivityAt: string;
}

export type AdminAction = 'suspend_user' | 'unsuspend_user' | 'hide_room';

/** `GET /api/v1/admin/logs` 的一筆。 */
export interface AdminLogEntry {
  /** 自動編號，轉成字串。 */
  id: string;
  adminDisplayName: string;
  action: AdminAction;
  /** 當時的 Email 或房號。 */
  targetLabel: string;
  reason: string;
  createdAt: string;
}

/** 停權、解除停權、下架的 body。 */
export interface AdminActionInput {
  reason: string;
}
