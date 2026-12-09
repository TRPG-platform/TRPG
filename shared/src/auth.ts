import type { User } from './models.js';

/** `GET /api/v1/auth/me`、登入、註冊成功時回傳的「自己」：比公開的 User 多一個 Email。 */
export interface Me extends User {
  email: string;
}
