import type { User } from './models.js';

/** `GET /api/v1/auth/me`、登入、註冊成功時回傳的「自己」：比公開的 User 多一個 Email 和是不是管理員。 */
export interface Me extends User {
  email: string;
  /** 管理員才會在頭像選單看到「管理後台」；真正的權限由後端檢查（#256）。 */
  isAdmin: boolean;
}

/** `GET /api/v1/auth/me/sessions` 的一筆：登入中的一台裝置。 */
export interface AccountSession {
  id: string;
  /** 瀏覽器與系統，例如「Chrome · Windows」；認不出來時是「未知的裝置」。 */
  device: string;
  /** ISO 8601 時間。 */
  lastSeenAt: string;
  /** 是不是發出這次請求的這台。 */
  isCurrent: boolean;
}

/** `GET /api/v1/auth/me/rooms` 的一筆：等待中或跑團中、自己擔任 GM 或以玩家加入的房間。 */
export interface AccountRoom {
  /** 六碼房號。 */
  id: string;
  /** 房名（劇本名稱）。 */
  title: string;
  role: 'gm' | 'pl';
}
