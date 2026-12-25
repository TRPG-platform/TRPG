// 第三方登入（OAuth 2.0 授權碼流程）兩家共用的部分：Google（#207）、Discord（#214）。
// 這裡放：前端網址、讀設定、state cookie＋比對、呼叫外部 API、新帳號暱稱。
// 各家只留自己的網址和資料格式（google.ts、discord.ts）。
// 這個檔不連資料庫，免資料庫測試可以直接 import。
import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { Request, Response } from 'express';
import { ApiError } from '../errors.js';
import { cookieSecurity } from './cookieSecurity.js';

const DEFAULT_APP_URL = 'http://localhost:5173';
const TIMEOUT_MS = 10_000; // 外部網站沒回應最多等 10 秒
const STATE_MAX_AGE_MS = 10 * 60 * 1000; // 10 分鐘內要登完

export type OAuthConfig = { clientId: string; clientSecret: string; redirectUri: string };

/** 兩家整理成同一個樣子，交給 router.ts 的 findOrCreateSocialUser 找人／建帳號 */
export type SocialProfile = {
  providerUserId: string; // 那一家的使用者編號，用這個認人，不用信箱
  email: string | null; // 轉小寫；Discord 可能沒有
  emailVerified: boolean; // 那一家說信箱驗證過，才能建帳號或合併
  name: string; // 新帳號暱稱用
};

/** 找人的結果：帳號 id，或不能登入的原因 */
export type SocialLoginResult = { userId: string } | { error: 'deleted' | 'unverified' | 'suspended' };

/** 前端網址：登入完、失敗時要轉回去的地方（跟重設密碼信用同一個設定） */
export const appUrl = () => (process.env.APP_URL?.trim() || DEFAULT_APP_URL).replace(/\/+$/, '');

/**
 * 讀某一家的設定（例如 prefix 'GOOGLE' 讀 GOOGLE_CLIENT_ID／SECRET／REDIRECT_URI）。
 * 沒填 Client ID／Secret 回 null（這家登入關閉，其他功能照舊）。
 */
export function readOAuthConfig(prefix: string, callbackPath: string): OAuthConfig | null {
  const clientId = process.env[`${prefix}_CLIENT_ID`]?.trim();
  const clientSecret = process.env[`${prefix}_CLIENT_SECRET`]?.trim();
  if (!clientId || !clientSecret) return null;
  // 開發時前端 5173 會把 /api 轉給後端，所以回呼網址預設掛在前端網址底下；部署時可以另外指定
  const redirectUri = process.env[`${prefix}_REDIRECT_URI`]?.trim() || `${appUrl()}${callbackPath}`;
  return { clientId, clientSecret, redirectUri };
}

// ---- state ----

/**
 * 一家一個 state cookie（例如 google_state，只送給 /api/v1/auth/google 底下）。
 * 去登入頁前放一個隨機值在 cookie，回來時比對，防止別人偽造回呼網址讓你登進他的帳號。
 */
export function oauthState(cookieName: string, path: string) {
  const options = () => ({ httpOnly: true, sameSite: 'lax' as const, path, ...cookieSecurity() });

  /** 產生 state 並放進 cookie（httpOnly；SameSite=Lax：從外部網站轉回來的那一下會帶上） */
  function start(res: Response): string {
    const state = randomBytes(32).toString('base64url');
    res.cookie(cookieName, state, { ...options(), maxAge: STATE_MAX_AGE_MS });
    return state;
  }

  /** 從 Cookie 標頭拿 state（不另外裝 cookie-parser；base64url 不用解碼） */
  function read(req: Request): string | undefined {
    for (const part of (req.headers.cookie ?? '').split(';')) {
      const [name, ...rest] = part.trim().split('=');
      if (name === cookieName) return rest.join('=');
    }
    return undefined;
  }

  /** 回呼時比對 state：cookie 和網址上的要一模一樣。不管對不對，cookie 都清掉（只能用一次） */
  function check(req: Request, res: Response): boolean {
    const saved = read(req);
    const got = req.query.state;
    res.clearCookie(cookieName, options());
    if (!saved || typeof got !== 'string') return false;
    const a = Buffer.from(saved);
    const b = Buffer.from(got);
    return a.length === b.length && timingSafeEqual(a, b); // 比對時間固定，猜不出對了幾個字
  }

  return { cookieName, start, check };
}

// ---- 呼叫外部 API ----

/**
 * 登入失敗的錯誤（一律 502）。日誌只記「哪家、哪一步、錯誤種類」，不記 code、token、Secret。
 * label 例如 'Google'；errorCode 例如 'google-failed'。
 */
export function oauthFailed(label: string, errorCode: string, why: string): ApiError {
  console.error(`[${label} 登入失敗] ${why}`);
  return new ApiError(502, errorCode, `${label} 登入失敗，請稍後再試`);
}

/** 呼叫外部 API 拿 JSON；連不上、逾時、不是 2xx 都丟 oauthFailed */
export async function callOAuthApi(
  label: string,
  errorCode: string,
  url: string,
  init: RequestInit,
  step: string,
): Promise<unknown> {
  let reason: string;
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.ok) return await res.json();
    reason = `HTTP ${res.status}`;
  } catch (err) {
    reason = err instanceof Error ? err.name : 'unknown';
  }
  throw oauthFailed(label, errorCode, `${step} ${reason}`);
}

/** 用 code 換 access token（Google、Discord 都是表單格式） */
export async function exchangeCode(
  label: string,
  errorCode: string,
  tokenUrl: string,
  config: OAuthConfig,
  code: string,
): Promise<string> {
  const token = (await callOAuthApi(
    label,
    errorCode,
    tokenUrl,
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
    throw oauthFailed(label, errorCode, '換 token 沒拿到 access_token');
  }
  return token.access_token;
}

// ---- 新帳號暱稱 ----

/** 名字截到 20 字；沒有名字就用信箱 @ 前面（也截到 20 字） */
export function nameOrEmail(name: string, email: string): string {
  const text = name || email.slice(0, email.indexOf('@'));
  return Array.from(text).slice(0, 20).join(''); // 用 Array.from 算字數，emoji 不會被切一半
}
