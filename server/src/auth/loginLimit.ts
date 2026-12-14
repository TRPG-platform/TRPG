// 密碼猜錯的次數限制：登入和修改密碼共用同一張 login_attempts 表（用 Email 算）
import { db } from '../db.js';
import { fromNow, LOGIN_MAX_FAILS, LOGIN_WINDOW_MINUTES, waitSeconds } from './rules.js';

/** 這個 Email 還要等幾秒才能再試密碼；0＝不用等。 */
export async function loginWaitSeconds(email: string): Promise<number> {
  const nth = await db.loginAttempt.findFirst({
    where: { email, createdAt: { gt: fromNow(-LOGIN_WINDOW_MINUTES * 60_000) } },
    orderBy: { createdAt: 'desc' },
    skip: LOGIN_MAX_FAILS - 1,
    select: { createdAt: true },
  });
  return waitSeconds(nth, LOGIN_WINDOW_MINUTES);
}
