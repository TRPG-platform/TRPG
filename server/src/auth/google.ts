// Google 登入（OAuth 2.0 授權碼流程），用 Node 內建的 fetch 手寫，不裝套件（#207）。
// 三步：① 轉去 Google 登入頁 → ② Google 帶 code 回來，用 code 換 token → ③ 用 token 拿使用者資料。
// state cookie、比對、呼叫外部 API 跟 Discord 共用，在 oauth.ts（#214）；這裡只留 Google 的網址和資料格式。
// 這個檔不連資料庫，免資料庫測試（server/tests/google.test.mjs）可以直接 import。
// Google 文件：https://developers.google.com/identity/protocols/oauth2/web-server
//
// 要開 Google 登入，在 server/.env 自己加（不寫進 .env.example）：
//   GOOGLE_CLIENT_ID、GOOGLE_CLIENT_SECRET：到 Google Cloud 建 OAuth 用戶端拿；留空時登入頁顯示「尚未開放」，其他功能照舊。
//   回呼網址登記 APP_URL + /api/v1/auth/google/callback。
//   GOOGLE_REDIRECT_URI：只有前後端不同站（回呼網址跟 APP_URL 不同）時才填。
import {
  callOAuthApi,
  exchangeCode,
  nameOrEmail,
  oauthFailed,
  oauthState,
  readOAuthConfig,
  type OAuthConfig,
} from './oauth.js';

export { appUrl } from './oauth.js';

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';
const CALLBACK_PATH = '/api/v1/auth/google/callback';
const LABEL = 'Google';
const FAILED = 'google-failed';

// 只有 Google 登入這兩支 API 會帶這個 cookie
const state = oauthState('google_state', '/api/v1/auth/google');
export const STATE_COOKIE = state.cookieName;
export const startState = state.start;
export const checkState = state.check;

export type GoogleConfig = OAuthConfig;

/** Google 給的使用者資料（只留我們要用的） */
export type GoogleProfile = {
  googleId: string; // Google 的使用者編號（sub），用這個認人，不用信箱
  email: string; // 一律轉小寫，跟 users.email 一樣
  emailVerified: boolean; // Google 說這個信箱驗證過，才能跟已註冊的帳號合併
  name: string;
};

/** 讀 Google 設定；沒填 Client ID／Secret 回 null（Google 登入關閉，其他功能照舊） */
export const readGoogleConfig = () => readOAuthConfig('GOOGLE', CALLBACK_PATH);

// ---- ① 轉去 Google ----

/** Google 登入頁網址 */
export function googleAuthUrl(config: GoogleConfig, stateValue: string): string {
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: 'code',
    scope: 'openid email profile', // 只要編號、信箱、名字
    state: stateValue,
    prompt: 'select_account', // 每次都讓人選帳號，方便換帳號測試
  });
  return `${AUTH_URL}?${params}`;
}

// ---- ② ③ 用 code 換 token，再拿使用者資料 ----

/** 用回呼拿到的 code 換使用者資料 */
export async function fetchGoogleProfile(
  config: GoogleConfig,
  code: string,
): Promise<GoogleProfile> {
  const accessToken = await exchangeCode(LABEL, FAILED, TOKEN_URL, config, code);
  const info = (await callOAuthApi(
    LABEL,
    FAILED,
    USERINFO_URL,
    { headers: { Authorization: `Bearer ${accessToken}` } },
    '拿使用者資料',
  )) as { sub?: unknown; email?: unknown; email_verified?: unknown; name?: unknown };
  if (typeof info.sub !== 'string' || !info.sub || typeof info.email !== 'string' || !info.email) {
    throw oauthFailed(LABEL, FAILED, '使用者資料缺編號或信箱');
  }
  return {
    googleId: info.sub,
    email: info.email.toLowerCase(),
    emailVerified: info.email_verified === true,
    name: typeof info.name === 'string' ? info.name.trim() : '',
  };
}

/** 新帳號的暱稱：Google 名字截到 20 字；沒有名字就用信箱 @ 前面（也截到 20 字） */
export const displayNameFrom = (profile: GoogleProfile) => nameOrEmail(profile.name, profile.email);
