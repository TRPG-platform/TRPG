// Google 登入（OAuth 2.0 授權碼流程），用 Node 內建的 fetch 手寫，不裝套件（#207）。
// 三步：① 轉去 Google 登入頁 → ② Google 帶 code 回來，用 code 換 token → ③ 用 token 拿使用者資料。
// state：去 Google 前放一個隨機值在 cookie，回來時比對，防止別人偽造回呼網址讓你登進他的帳號。
// 這個檔不連資料庫，免資料庫測試（server/tests/google.test.mjs）可以直接 import。
// Google 文件：https://developers.google.com/identity/protocols/oauth2/web-server
//
// 要開 Google 登入，在 server/.env 自己加（不寫進 .env.example）：
//   GOOGLE_CLIENT_ID、GOOGLE_CLIENT_SECRET：到 Google Cloud 建 OAuth 用戶端拿；留空時登入頁顯示「尚未開放」，其他功能照舊。
//   回呼網址登記 APP_URL + /api/v1/auth/google/callback。
//   GOOGLE_REDIRECT_URI：只有前後端不同站（回呼網址跟 APP_URL 不同）時才填。
import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { Request, Response } from 'express';
import { ApiError } from '../errors.js';

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';
const DEFAULT_APP_URL = 'http://localhost:5173';
const CALLBACK_PATH = '/api/v1/auth/google/callback';
const TIMEOUT_MS = 10_000; // Google 沒回應最多等 10 秒

export const STATE_COOKIE = 'google_state';
const STATE_PATH = '/api/v1/auth/google'; // 只有 Google 登入這兩支 API 會帶這個 cookie
const STATE_MAX_AGE_MS = 10 * 60 * 1000; // 10 分鐘內要登完

export type GoogleConfig = { clientId: string; clientSecret: string; redirectUri: string };

/** Google 給的使用者資料（只留我們要用的） */
export type GoogleProfile = {
  googleId: string; // Google 的使用者編號（sub），用這個認人，不用信箱
  email: string; // 一律轉小寫，跟 users.email 一樣
  emailVerified: boolean; // Google 說這個信箱驗證過，才能跟已註冊的帳號合併
  name: string;
};

/** 前端網址：登入完、失敗時要轉回去的地方（跟重設密碼信用同一個設定） */
export const appUrl = () => (process.env.APP_URL?.trim() || DEFAULT_APP_URL).replace(/\/+$/, '');

/** 讀 Google 設定；沒填 Client ID／Secret 回 null（Google 登入關閉，其他功能照舊） */
export function readGoogleConfig(): GoogleConfig | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;
  // 開發時前端 5173 會把 /api 轉給後端，所以回呼網址預設掛在前端網址底下；部署時可以另外指定
  const redirectUri = process.env.GOOGLE_REDIRECT_URI?.trim() || `${appUrl()}${CALLBACK_PATH}`;
  return { clientId, clientSecret, redirectUri };
}

// ---- state ----

/** 產生 state 並放進 cookie（httpOnly；SameSite=Lax：從 Google 轉回來的那一下會帶上） */
export function startState(res: Response): string {
  const state = randomBytes(32).toString('base64url');
  res.cookie(STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: 'lax',
    path: STATE_PATH,
    maxAge: STATE_MAX_AGE_MS,
  });
  return state;
}

/** 從 Cookie 標頭拿 state（不另外裝 cookie-parser；base64url 不用解碼） */
function readStateCookie(req: Request): string | undefined {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === STATE_COOKIE) return rest.join('=');
  }
  return undefined;
}

/** 回呼時比對 state：cookie 和網址上的要一模一樣。不管對不對，cookie 都清掉（只能用一次） */
export function checkState(req: Request, res: Response): boolean {
  const saved = readStateCookie(req);
  const got = req.query.state;
  res.clearCookie(STATE_COOKIE, { httpOnly: true, sameSite: 'lax', path: STATE_PATH });
  if (!saved || typeof got !== 'string') return false;
  const a = Buffer.from(saved);
  const b = Buffer.from(got);
  return a.length === b.length && timingSafeEqual(a, b); // 比對時間固定，猜不出對了幾個字
}

// ---- ① 轉去 Google ----

/** Google 登入頁網址 */
export function googleAuthUrl(config: GoogleConfig, state: string): string {
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: 'code',
    scope: 'openid email profile', // 只要編號、信箱、名字
    state,
    prompt: 'select_account', // 每次都讓人選帳號，方便換帳號測試
  });
  return `${AUTH_URL}?${params}`;
}

// ---- ② ③ 用 code 換 token，再拿使用者資料 ----

// 呼叫 Google；失敗只記錯誤種類，不記 code、token、Secret
async function callGoogle(url: string, init: RequestInit, step: string): Promise<unknown> {
  let reason: string;
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.ok) return await res.json();
    reason = `HTTP ${res.status}`;
  } catch (err) {
    reason = err instanceof Error ? err.name : 'unknown';
  }
  console.error(`[Google 登入失敗] ${step} ${reason}`);
  throw new ApiError(502, 'google-failed', 'Google 登入失敗，請稍後再試');
}

/** 用回呼拿到的 code 換使用者資料 */
export async function fetchGoogleProfile(
  config: GoogleConfig,
  code: string,
): Promise<GoogleProfile> {
  const token = (await callGoogle(
    TOKEN_URL,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: config.clientId,
        client_secret: config.clientSecret, // Secret 只在後端用，不會給前端
        redirect_uri: config.redirectUri,
        grant_type: 'authorization_code',
      }),
    },
    '換 token',
  )) as { access_token?: unknown };
  if (typeof token.access_token !== 'string') {
    console.error('[Google 登入失敗] 換 token 沒拿到 access_token');
    throw new ApiError(502, 'google-failed', 'Google 登入失敗，請稍後再試');
  }

  const info = (await callGoogle(
    USERINFO_URL,
    { headers: { Authorization: `Bearer ${token.access_token}` } },
    '拿使用者資料',
  )) as { sub?: unknown; email?: unknown; email_verified?: unknown; name?: unknown };
  if (typeof info.sub !== 'string' || !info.sub || typeof info.email !== 'string' || !info.email) {
    console.error('[Google 登入失敗] 使用者資料缺編號或信箱');
    throw new ApiError(502, 'google-failed', 'Google 登入失敗，請稍後再試');
  }
  return {
    googleId: info.sub,
    email: info.email.toLowerCase(),
    emailVerified: info.email_verified === true,
    name: typeof info.name === 'string' ? info.name.trim() : '',
  };
}

/** 新帳號的暱稱：Google 名字截到 20 字；沒有名字就用信箱 @ 前面（也截到 20 字） */
export function displayNameFrom(profile: GoogleProfile): string {
  const name = profile.name || profile.email.slice(0, profile.email.indexOf('@'));
  return Array.from(name).slice(0, 20).join(''); // 用 Array.from 算字數，emoji 不會被切一半
}
