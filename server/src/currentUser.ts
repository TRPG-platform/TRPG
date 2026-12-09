import type { Request } from 'express';

// 目前登入的使用者是誰。
//
// TODO(account-auth)：帳號組做好登入後，改成從登入 cookie 找出使用者，沒登入時回 null（API 回 401）。
// 在那之前先用固定的開發用使用者，讓各功能的 API 可以先寫、先測。
// 開發時可以在請求加上 X-Dev-User-Id 標頭，假裝成別的使用者（例如測「看別人的角色回 404」）；
// 正式環境（NODE_ENV=production）不接受這個標頭。

/** 開發用的固定使用者 ID。 */
export const DEV_USER_ID = '00000000-0000-4000-8000-000000000001';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function getCurrentUserId(req: Request): string | null {
  const devUser = req.get('X-Dev-User-Id');
  if (process.env.NODE_ENV !== 'production' && devUser && UUID_PATTERN.test(devUser)) {
    return devUser.toLowerCase();
  }
  return DEV_USER_ID;
}

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}
