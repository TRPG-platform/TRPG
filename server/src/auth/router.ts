// 帳號 API：登入、我是誰、登出、寄驗證碼、註冊、忘記密碼、設新密碼（README 第二節 #3 #5 #4 #1 #2 #6 #7）
// 帳號設定（改暱稱、頭像、改密碼、裝置管理）在 me.ts，掛在 /me 底下；共用小工具在 rules.ts
import { randomBytes, randomInt } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router, type Request } from 'express';
import { Prisma, type PrismaClient } from '../generated/prisma/client.js';
import { teamEmails, teamOnly } from '../currentUser.js';
import { db } from '../db.js';
import { ApiError, validationError } from '../errors.js';
import { addSampleScripts } from '../scripts/sample-scripts.js';
import { discordRouter } from './discordRouter.js';
import {
  appUrl,
  checkState,
  fetchGoogleProfile,
  googleAuthUrl,
  readGoogleConfig,
  startState,
  type GoogleProfile,
} from './google.js';
import { loginWaitSeconds } from './loginLimit.js';
import { passwordResetMail, requireMailDelivery, sendMail, verificationMail } from './mailer.js';
import { meRouter } from './me.js';
import { nameOrEmail, type SocialLoginResult, type SocialProfile } from './oauth.js';
import {
  PASSWORD_RULE_MESSAGE,
  SEVEN_DAYS_MS,
  clearSidCookie,
  fromNow,
  hashToken,
  isValidPassword,
  meSelect,
  readSid,
  setSidCookie,
  toMe,
  waitSeconds,
} from './rules.js';

// 交易裡拿到的 tx 型別（createSession 這種小工具可以收 db 或 tx）
type Db = PrismaClient | Prisma.TransactionClient;

// Prisma 錯誤碼：P2002＝撞到唯一規則（例如 Email 重複），P2025＝找不到要更新的那一筆
const isPrismaError = (err: unknown, code: 'P2002' | 'P2025') =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === code;

export const authRouter = Router();

const ONE_HOUR_MS = 60 * 60 * 1000; // 重設密碼連結 1 小時過期
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESEND_SECONDS = 60; // 驗證碼 60 秒內不能重寄（提案）
const CODE_MINUTES = 10; // 驗證碼 10 分鐘過期（提案）
const MAX_CODE_ATTEMPTS = 5; // 驗證碼猜錯 5 次作廢（提案）
const SEND_MAX_PER_IP = 30; // 寄驗證碼：同一個 IP 最多寄 30 封（同一個學校網路常共用 IP）…（提案）
const SEND_WINDOW_MINUTES = 60; // …在 1 小時內（提案）
const RESET_MAX_PER_IP = 10; // 忘記密碼：同一個 IP 最多請求 10 次…（提案，跟寄驗證碼分開算）
const RESET_WINDOW_MINUTES = 60; // …在 1 小時內（提案）

// ---- 小工具 ----

// 註冊用的 Email 檢查：格式對、@ 前面 6–30 字。沒問題回 null，有問題回錯誤訊息
function checkRegisterEmail(email: unknown): string | null {
  if (typeof email !== 'string' || email.length > 254 || !EMAIL_RE.test(email)) {
    return '請輸入正確的 Email';
  }
  const local = email.slice(0, email.lastIndexOf('@'));
  if (local.length < 6 || local.length > 30) return 'Email @ 前面要 6–30 個字';
  return null;
}

// 這個 Email 有沒有人用過（資料庫一律存小寫，已刪除的也算）
async function isEmailTaken(lowerEmail: string): Promise<boolean> {
  return (await db.user.count({ where: { email: lowerEmail } })) > 0;
}

// 建登入狀態：token 原文給 cookie，資料庫只放雜湊；User-Agent 截到 500 字。
// client 可以是 db，也可以是交易裡的 tx（註冊要跟建帳號放同一個交易）
async function createSession(client: Db, userId: string, req: Request) {
  const token = randomBytes(32).toString('base64url');
  await client.session.create({
    data: {
      tokenHash: hashToken(token),
      userId,
      userAgent: req.get('user-agent')?.slice(0, 500) ?? null,
      expiresAt: fromNow(SEVEN_DAYS_MS),
    },
  });
  return token;
}

// 這個 IP 還要等幾秒才能再寄驗證碼；0＝不用等
async function sendWaitSeconds(ip: string): Promise<number> {
  const nth = await db.verificationCodeSend.findFirst({
    where: { ip, createdAt: { gt: fromNow(-SEND_WINDOW_MINUTES * 60_000) } },
    orderBy: { createdAt: 'desc' },
    skip: SEND_MAX_PER_IP - 1,
    select: { createdAt: true },
  });
  return waitSeconds(nth, SEND_WINDOW_MINUTES);
}

// 這個 IP 還要等幾秒才能再請求忘記密碼；0＝不用等
async function resetWaitSeconds(ip: string): Promise<number> {
  const nth = await db.passwordResetRequest.findFirst({
    where: { ip, createdAt: { gt: fromNow(-RESET_WINDOW_MINUTES * 60_000) } },
    orderBy: { createdAt: 'desc' },
    skip: RESET_MAX_PER_IP - 1,
    select: { createdAt: true },
  });
  return waitSeconds(nth, RESET_WINDOW_MINUTES);
}

// ---- ① POST /api/v1/auth/login ----
authRouter.post('/login', async (req, res) => {
  const { email, password } = req.body ?? {};

  // 只看 Email 格式和密碼不是空的（@ 前面 6–30 字只在註冊檢查）
  const fields: Record<string, string> = {};
  if (typeof email !== 'string' || email.length > 254 || !EMAIL_RE.test(email.trim())) {
    fields.email = '請輸入正確的 Email';
  }
  if (typeof password !== 'string' || password === '') fields.password = '請輸入密碼';
  if (Object.keys(fields).length > 0) throw validationError(fields);

  const lowerEmail = email.trim().toLowerCase();
  if (teamOnly() && !teamEmails.includes(lowerEmail)) {
    throw new ApiError(403, 'team-only', '請使用指定的組員測試帳號');
  }
  const user = await db.user.findUnique({
    where: { email: lowerEmail },
    select: { ...meSelect, passwordHash: true, deletedAt: true, suspendedAt: true },
  });
  if (!user) throw new ApiError(401, 'account-not-registered', '此帳號未註冊');
  if (user.deletedAt) throw new ApiError(401, 'account-deleted', '此帳號已刪除');

  // 次數限制：15 分鐘內已經猜錯 5 次 → 429，連密碼都不比對
  const wait = await loginWaitSeconds(lowerEmail);
  if (wait > 0) {
    res.set('Retry-After', String(wait));
    throw new ApiError(429, 'rate-limited', '請稍後再試');
  }

  // 只用 Google 登入的人沒有密碼（#207）：當成密碼錯，不透露他是用 Google 註冊的
  if (!user.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) {
    // 只記猜錯；ip 先記著，之後要用 IP 擋也查得到
    await db.loginAttempt.create({ data: { email: lowerEmail, ip: req.ip ?? null } });
    throw new ApiError(401, 'invalid-credentials', '帳號或密碼錯誤');
  }

  // 登入成功：這個 Email 的猜錯紀錄清掉
  await db.loginAttempt.deleteMany({ where: { email: lowerEmail } });

  // 停權（#256）：密碼對了才說，避免別人用這句話試出某個 Email 被停權
  if (user.suspendedAt) throw new ApiError(403, 'account-suspended', '此帳號已被停權');

  const token = await createSession(db, user.id, req);
  setSidCookie(res, token);
  res.json(toMe(user));
});

// ---- ② GET /api/v1/auth/me ----
authRouter.get('/me', async (req, res) => {
  const token = readSid(req);
  if (!token) throw new ApiError(401, 'unauthorized', '請先登入');

  // 同一句 UPDATE：找有效的登入狀態（沒過期、帳號沒刪除、沒停權）→ 延 7 天、更新最後使用時間 → 順便拿使用者資料。
  // 條件不符就沒有那一筆，Prisma 丟 P2025
  try {
    const session = await db.session.update({
      where: {
        tokenHash: hashToken(token),
        expiresAt: { gt: new Date() },
        user: { deletedAt: null, suspendedAt: null },
      },
      data: { expiresAt: fromNow(SEVEN_DAYS_MS), lastSeenAt: new Date() },
      select: { user: { select: meSelect } },
    });
    setSidCookie(res, token); // cookie 也跟著延 7 天
    res.json(toMe(session.user));
  } catch (err) {
    if (!isPrismaError(err, 'P2025')) throw err;
    clearSidCookie(res); // cookie 已經沒用了，順手清掉
    throw new ApiError(401, 'unauthorized', '請先登入');
  }
});

// ---- 帳號設定：/api/v1/auth/me/…（me.ts）----
// 要放在 GET /me 後面：GET /me 已經在上面處理完，其他方法和子網址才進 meRouter
authRouter.use('/me', meRouter);

// ---- ③ POST /api/v1/auth/logout ----
authRouter.post('/logout', async (req, res) => {
  const token = readSid(req);
  if (token) await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  clearSidCookie(res);
  res.status(204).end(); // 沒登入也回 204
});

// ---- ④ POST /api/v1/auth/verification-codes 寄註冊驗證碼 ----
authRouter.post('/verification-codes', async (req, res) => {
  requireMailDelivery();
  const raw = req.body?.email;
  const emailError = checkRegisterEmail(typeof raw === 'string' ? raw.trim() : raw);
  if (emailError) throw validationError({ email: emailError });
  const email = (raw as string).trim().toLowerCase(); // 一律存小寫

  if (await isEmailTaken(email)) throw new ApiError(409, 'email-taken', '此 Email 已被使用');

  // IP 次數限制：1 小時內這個 IP 已經寄了 30 封 → 429
  const ip = req.ip ?? 'unknown';
  const ipWait = await sendWaitSeconds(ip);
  if (ipWait > 0) {
    res.set('Retry-After', String(ipWait));
    throw new ApiError(429, 'rate-limited', '請稍後再試');
  }

  // 6 位數驗證碼；資料庫只存 bcrypt 雜湊
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const codeHash = await bcrypt.hash(code, 10);

  // 一個 Email 只留最新一筆：有舊的就覆蓋（猜錯次數歸零），沒有就新增。
  // 1. 只更新「超過 60 秒」的舊紀錄；太新的不會被更新（count 是 0）
  const now = new Date();
  const data = { codeHash, attempts: 0, sentAt: now, expiresAt: fromNow(CODE_MINUTES * 60_000) };
  const { count } = await db.emailVerificationCode.updateMany({
    where: { email, sentAt: { lte: new Date(now.getTime() - RESEND_SECONDS * 1000) } },
    data,
  });
  if (count === 0) {
    // 2. 沒更新到：可能是第一次寄 → 新增。撞到 P2002＝已經有一筆而且太新 → 429。
    //    兩個請求同時進來，也只有一個能新增成功
    try {
      await db.emailVerificationCode.create({ data: { email, ...data } });
    } catch (err) {
      if (!isPrismaError(err, 'P2002')) throw err;
      // 算還要等幾秒，放在 Retry-After 標頭
      const row = await db.emailVerificationCode.findUnique({
        where: { email },
        select: { sentAt: true },
      });
      const wait = row
        ? Math.max(1, Math.ceil(RESEND_SECONDS - (Date.now() - row.sentAt.getTime()) / 1000))
        : RESEND_SECONDS;
      res.set('Retry-After', String(wait));
      throw new ApiError(429, 'rate-limited', '請稍後再試');
    }
  }

  // 真的要寄了才記一筆（60 秒內重寄被擋的不算）
  const sent = await db.verificationCodeSend.create({ data: { ip }, select: { id: true } });

  // 有填 RESEND_API_KEY 就寄信，沒填就印在後端終端機
  try {
    await sendMail(
      email,
      verificationMail(code, CODE_MINUTES),
      `[驗證碼] ${email}：${code}（${CODE_MINUTES} 分鐘內有效）`,
    );
  } catch (err) {
    // 寄失敗：這次的驗證碼和寄送次數都收回，使用者可以馬上重寄。
    // 比對 codeHash，免得刪到別的請求剛寄的新驗證碼
    await db.emailVerificationCode.deleteMany({ where: { email, codeHash } });
    await db.verificationCodeSend.deleteMany({ where: { id: sent.id } });
    throw err;
  }
  res.status(204).end();
});

// ---- ⑤ POST /api/v1/auth/register 註冊並登入 ----
authRouter.post('/register', async (req, res) => {
  const {
    email: rawEmail,
    displayName: rawName,
    password,
    passwordConfirm,
    verificationCode,
  } = req.body ?? {};
  const email = typeof rawEmail === 'string' ? rawEmail.trim() : rawEmail;
  const displayName = typeof rawName === 'string' ? rawName.trim() : rawName;

  // 1. 欄位檢查：有錯就一次全部回傳
  const fields: Record<string, string> = {};
  const emailError = checkRegisterEmail(email);
  if (emailError) fields.email = emailError;
  // [...字串].length 才是真正的字數（emoji 算 1 個），跟資料庫 char_length 一樣
  const nameLength = typeof displayName === 'string' ? [...displayName].length : 0;
  if (nameLength < 1 || nameLength > 20) fields.displayName = '暱稱要 1–20 個字';
  if (!isValidPassword(password)) {
    fields.password = PASSWORD_RULE_MESSAGE;
  } else if (passwordConfirm !== password) {
    fields.passwordConfirm = '兩次輸入的密碼不一樣';
  }
  if (typeof verificationCode !== 'string' || !/^[0-9]{6}$/.test(verificationCode)) {
    fields.verificationCode = '請輸入 6 位數驗證碼';
  }
  if (Object.keys(fields).length > 0) throw validationError(fields);

  const lowerEmail = (email as string).toLowerCase();

  // 2. Email 已被使用（已刪除的也算）
  if (await isEmailTaken(lowerEmail)) throw new ApiError(409, 'email-taken', '此 Email 已被使用');

  // 3. 驗證碼：先把猜的次數 +1（同一句 UPDATE，兩個請求同時猜也不會多猜）
  //    沒有這筆、過期、已經猜滿 5 次 → 不會更新，Prisma 丟 P2025
  let codeHash: string;
  try {
    ({ codeHash } = await db.emailVerificationCode.update({
      where: {
        email: lowerEmail,
        expiresAt: { gt: new Date() },
        attempts: { lt: MAX_CODE_ATTEMPTS },
      },
      data: { attempts: { increment: 1 } },
      select: { codeHash: true },
    }));
  } catch (err) {
    if (!isPrismaError(err, 'P2025')) throw err;
    throw validationError({ verificationCode: '驗證碼已失效，請重新寄送' });
  }
  if (!(await bcrypt.compare(verificationCode, codeHash))) {
    throw validationError({ verificationCode: '驗證碼不正確' });
  }

  // 4. 密碼雜湊（跟測試帳號一樣用 bcrypt）
  const passwordHash = await bcrypt.hash(password, 10);

  // 5. 同一個交易：建帳號、刪驗證碼、建登入狀態。中間出錯就全部取消
  try {
    const { user, token } = await db.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { email: lowerEmail, displayName, passwordHash },
        select: meSelect,
      });
      await tx.emailVerificationCode.deleteMany({ where: { email: lowerEmail } });
      const token = await createSession(tx, user.id, req);
      return { user, token };
    });
    await addSampleScripts(db, user.id); // 帳號建好後才加入範例劇本（#362），失敗也照常註冊
    setSidCookie(res, token);
    res.status(201).json(toMe(user));
  } catch (err) {
    // 兩個人同時註冊同一個 Email：資料庫唯一規則擋下來，Prisma 錯誤碼 P2002
    if (isPrismaError(err, 'P2002')) throw new ApiError(409, 'email-taken', '此 Email 已被使用');
    throw err;
  }
});

// ---- ⑥ POST /api/v1/auth/password-resets 忘記密碼，寄重設連結 ----
authRouter.post('/password-resets', async (req, res) => {
  requireMailDelivery();
  const raw = req.body?.email;
  const email = typeof raw === 'string' ? raw.trim() : raw;
  if (typeof email !== 'string' || email.length > 254 || !EMAIL_RE.test(email)) {
    throw validationError({ email: '請輸入正確的 Email' });
  }
  const lowerEmail = email.toLowerCase();

  // IP 次數限制：1 小時內這個 IP 已經請求 10 次 → 429
  const ip = req.ip ?? 'unknown';
  const ipWait = await resetWaitSeconds(ip);
  if (ipWait > 0) {
    res.set('Retry-After', String(ipWait));
    throw new ApiError(429, 'rate-limited', '請稍後再試');
  }
  // 每次請求都記一筆：沒註冊的 Email 也算，免得被試出哪些 Email 有帳號
  await db.passwordResetRequest.create({ data: { ip } });

  // 只有存在、沒刪除的帳號才產生連結；沒有的話什麼都不做，但一樣回 202
  const user = await db.user.findFirst({
    where: { email: lowerEmail, deletedAt: null },
    select: { id: true },
  });
  if (user) {
    // 60 秒內已經寄過就不再寄（不回 429，免得被試出這個 Email 有註冊）
    const recent = await db.passwordReset.count({
      where: { userId: user.id, createdAt: { gt: fromNow(-RESEND_SECONDS * 1000) } },
    });
    if (!recent) {
      // 隨機代碼：原文只放連結，資料庫只存 SHA-256；1 小時過期
      const token = randomBytes(32).toString('base64url');
      await db.passwordReset.create({
        data: { tokenHash: hashToken(token), userId: user.id, expiresAt: fromNow(ONE_HOUR_MS) },
      });
      // 有填 RESEND_API_KEY 就寄信，沒填就印在後端終端機。
      // 不等寄信結果、寄失敗也照樣回 202：只有註冊過的 Email 才會寄，
      // 回錯誤或回得比較慢，都會被試出這個 Email 有沒有帳號。失敗原因 sendMail 已經記在日誌
      sendMail(
        lowerEmail,
        passwordResetMail(token),
        `[重設密碼] ${lowerEmail}：/forgot-password?token=${token}（1 小時內有效）`,
      ).catch(() => {});
    }
  }

  res.status(202).end();
});

// ---- ⑦ PUT /api/v1/auth/password 用重設連結設定新密碼 ----
authRouter.put('/password', async (req, res) => {
  const { resetToken, password, passwordConfirm } = req.body ?? {};

  // 1. 新密碼檢查：跟註冊一樣
  if (!isValidPassword(password)) {
    throw validationError({ password: PASSWORD_RULE_MESSAGE });
  }
  if (passwordConfirm !== password) {
    throw validationError({ passwordConfirm: '兩次輸入的密碼不一樣' });
  }

  const linkInvalid = () => new ApiError(400, 'reset-link-invalid', '連結已失效，請重新申請');
  if (typeof resetToken !== 'string' || resetToken === '') throw linkInvalid();

  // 2. 先查連結有沒有效（便宜），沒效就直接擋，不用跑 bcrypt。
  //    不然亂打 token 也會讓伺服器做慢的雜湊，可以拿來拖垮 CPU（STRIDE：阻斷服務）。
  //    這裡只是先擋一次；真正「只能用一次」還是靠下面交易裡的搶占 UPDATE
  const valid = await db.passwordReset.count({
    where: {
      tokenHash: hashToken(resetToken),
      usedAt: null,
      expiresAt: { gt: new Date() },
      user: { deletedAt: null },
    },
  });
  if (!valid) throw linkInvalid();

  // 3. 連結有效才算密碼雜湊（比較慢），不要卡在交易裡
  const passwordHash = await bcrypt.hash(password, 10);

  // 4. 同一個交易：用掉連結、改密碼、全部裝置登出。中間出錯（丟錯誤）就全部取消
  await db.$transaction(async (tx) => {
    // 同一句 UPDATE 搶占：沒用過、沒過期、帳號沒刪除才會更新 → 只能用一次
    let userId: string;
    try {
      ({ userId } = await tx.passwordReset.update({
        where: {
          tokenHash: hashToken(resetToken),
          usedAt: null,
          expiresAt: { gt: new Date() },
          user: { deletedAt: null },
        },
        data: { usedAt: new Date() },
        select: { userId: true },
      }));
    } catch (err) {
      if (isPrismaError(err, 'P2025')) throw linkInvalid();
      throw err;
    }
    await tx.user.update({ where: { id: userId }, data: { passwordHash } }); // updatedAt 自動更新
    await tx.session.deleteMany({ where: { userId } }); // 全部裝置登出（提案）
  });

  clearSidCookie(res); // 這台如果有舊 cookie 也清掉
  res.status(204).end();
});

// ---- ⑧ GET /api/v1/auth/google 轉去 Google 登入頁（#207）----
// 前端是「整頁跳轉」過來的（不是 fetch），所以成功、失敗都用轉址回前端
authRouter.get('/google', (_req, res) => {
  const config = readGoogleConfig();
  if (!config) return res.redirect(`${appUrl()}/login?google=unavailable`); // 沒填設定：登入頁顯示尚未開放
  res.redirect(googleAuthUrl(config, startState(res)));
});

// 找到的帳號能不能登入：已刪除、已停權（#256）都不建 session
function loginResult(user: { id: string; deletedAt: Date | null; suspendedAt: Date | null }): SocialLoginResult {
  if (user.deletedAt) return { error: 'deleted' };
  if (user.suspendedAt) return { error: 'suspended' };
  return { userId: user.id };
}

// 用第三方登入的資料找人（Google #207、Discord #214 共用）：回傳帳號 id，或找不到能登入的原因
async function findOrCreateSocialUser(
  provider: 'google' | 'discord',
  profile: SocialProfile,
  retried = false,
): Promise<SocialLoginResult> {
  // 1. 綁過 → 就是他（認那一家的使用者編號，不認信箱）
  const { providerUserId } = profile;
  const linked = await db.socialAccount.findUnique({
    where: { provider_providerUserId: { provider, providerUserId } },
    select: { user: { select: { id: true, deletedAt: true, suspendedAt: true } } },
  });
  if (linked) return loginResult(linked.user);

  // 沒綁過：沒有信箱、或那一家沒驗證過的信箱，不能拿來建帳號或合併（不然別人能冒用信箱）
  if (!profile.email || !profile.emailVerified) return { error: 'unverified' };
  const link = { provider, providerUserId, email: profile.email };

  try {
    // 2. 信箱跟已註冊的一樣 → 綁到原本的帳號（已刪除的信箱也算，顯示已刪除）
    const user = await db.user.findUnique({
      where: { email: profile.email },
      select: { id: true, deletedAt: true, suspendedAt: true },
    });
    if (user) {
      if (user.deletedAt) return { error: 'deleted' };
      await db.socialAccount.create({ data: { ...link, userId: user.id } });
      return loginResult(user); // 停權的人一樣綁上，但不能登入
    }

    // 3. 都沒有 → 建新帳號（沒有密碼）＋綁定
    const created = await db.user.create({
      data: {
        email: profile.email,
        displayName: nameOrEmail(profile.name, profile.email),
        passwordHash: null,
        socialAccounts: { create: link },
      },
      select: { id: true },
    });
    await addSampleScripts(db, created.id); // 新帳號才加入範例劇本（#362），失敗也照常登入
    return { userId: created.id };
  } catch (err) {
    // 同一個人同時按兩次：另一邊剛好先建好 → 重找一次就會找到
    if (!retried && isPrismaError(err, 'P2002')) {
      return findOrCreateSocialUser(provider, profile, true);
    }
    throw err;
  }
}

// ---- ⑨ GET /api/v1/auth/google/callback Google 登完轉回來（#207）----
authRouter.get('/google/callback', async (req, res) => {
  // 失敗：轉回登入頁，?google= 告訴前端顯示哪句話；成功：回首頁
  const back = (error?: 'failed' | 'cancelled' | 'deleted' | 'unverified' | 'suspended') =>
    res.redirect(error ? `${appUrl()}/login?google=${error}` : `${appUrl()}/`);

  const config = readGoogleConfig();
  if (!config || !checkState(req, res)) return back('failed'); // state 不對：可能被偽造，不往下做
  const { code, error } = req.query;
  if (typeof code !== 'string' || code === '') {
    return back(error === 'access_denied' ? 'cancelled' : 'failed'); // 在 Google 頁按了取消
  }

  let profile: GoogleProfile;
  try {
    profile = await fetchGoogleProfile(config, code);
  } catch {
    return back('failed'); // 原因已經印在終端機
  }

  const result = await findOrCreateSocialUser('google', {
    providerUserId: profile.googleId,
    email: profile.email,
    emailVerified: profile.emailVerified,
    name: profile.name,
  });
  if ('error' in result) return back(result.error);

  const token = await createSession(db, result.userId, req);
  setSidCookie(res, token);
  back();
});

// ---- ⑩ ⑪ Discord 登入（#214）：兩支 API 在 discordRouter.ts，找人、建 session 跟 Google 同一套 ----
authRouter.use(
  discordRouter({
    findUser: (profile) => findOrCreateSocialUser('discord', profile),
    startSession: (userId, req) => createSession(db, userId, req),
  }),
);
