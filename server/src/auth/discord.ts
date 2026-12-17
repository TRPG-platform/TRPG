// Discord 登入（OAuth 2.0 授權碼流程），跟 Google 一樣用 Node 內建的 fetch 手寫，不裝套件（#214）。
// 三步：① 轉去 Discord 授權頁 → ② Discord 帶 code 回來，用 code 換 token → ③ 用 token 拿使用者資料。
// state cookie、比對、呼叫外部 API 跟 Google 共用，在 oauth.ts；這裡只留 Discord 的網址和資料格式。
// 這個檔不連資料庫，免資料庫測試（server/tests/discord.test.mjs）可以直接 import。
// Discord 文件：https://discord.com/developers/docs/topics/oauth2
//
// 要開 Discord 登入，在 server/.env 自己加（不寫進 .env.example）：
//   DISCORD_CLIENT_ID、DISCORD_CLIENT_SECRET：到 Discord Developer Portal 建 Application，在「OAuth2」頁拿；
//     留空時登入頁顯示「尚未開放」，其他功能照舊。
//   回呼網址在「OAuth2 → Redirects」登記 APP_URL + /api/v1/auth/discord/callback。
//   DISCORD_REDIRECT_URI：只有前後端不同站（回呼網址跟 APP_URL 不同）時才填。
import {
  callOAuthApi,
  exchangeCode,
  oauthFailed,
  oauthState,
  readOAuthConfig,
  type OAuthConfig,
} from './oauth.js';

const AUTH_URL = 'https://discord.com/oauth2/authorize';
const TOKEN_URL = 'https://discord.com/api/oauth2/token';
const USER_URL = 'https://discord.com/api/users/@me';
const CALLBACK_PATH = '/api/v1/auth/discord/callback';
const LABEL = 'Discord';
const FAILED = 'discord-failed';

// 只有 Discord 登入這兩支 API 會帶這個 cookie
const state = oauthState('discord_state', '/api/v1/auth/discord');
export const DISCORD_STATE_COOKIE = state.cookieName;
export const startDiscordState = state.start;
export const checkDiscordState = state.check;

export type DiscordConfig = OAuthConfig;

/** Discord 給的使用者資料（只留我們要用的） */
export type DiscordProfile = {
  discordId: string; // Discord 的使用者編號（id），用這個認人，不用信箱
  email: string | null; // 只用手機註冊的 Discord 帳號沒有信箱；有的話一律轉小寫
  emailVerified: boolean; // Discord 說這個信箱驗證過，才能建帳號或跟已註冊的帳號合併
  name: string; // 顯示名稱（global_name），沒有就用 username
};

/** 讀 Discord 設定；沒填 Client ID／Secret 回 null（Discord 登入關閉，其他功能照舊） */
export const readDiscordConfig = () => readOAuthConfig('DISCORD', CALLBACK_PATH);

// ---- ① 轉去 Discord ----

/** Discord 授權頁網址 */
export function discordAuthUrl(config: DiscordConfig, stateValue: string): string {
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: 'code',
    scope: 'identify email', // 只要編號、名字、信箱
    state: stateValue,
    prompt: 'consent', // 每次都顯示授權畫面（才測得到「取消」）
  });
  return `${AUTH_URL}?${params}`;
}

// ---- ② ③ 用 code 換 token，再拿使用者資料 ----

/** 用回呼拿到的 code 換使用者資料 */
export async function fetchDiscordProfile(
  config: DiscordConfig,
  code: string,
): Promise<DiscordProfile> {
  const accessToken = await exchangeCode(LABEL, FAILED, TOKEN_URL, config, code);
  const info = (await callOAuthApi(
    LABEL,
    FAILED,
    USER_URL,
    { headers: { Authorization: `Bearer ${accessToken}` } },
    '拿使用者資料',
  )) as {
    id?: unknown;
    email?: unknown;
    verified?: unknown;
    global_name?: unknown;
    username?: unknown;
  };
  if (typeof info.id !== 'string' || !info.id) {
    throw oauthFailed(LABEL, FAILED, '使用者資料缺編號');
  }
  const email = typeof info.email === 'string' && info.email ? info.email.toLowerCase() : null;
  const globalName = typeof info.global_name === 'string' ? info.global_name.trim() : '';
  const username = typeof info.username === 'string' ? info.username.trim() : '';
  return {
    discordId: info.id,
    email,
    emailVerified: email !== null && info.verified === true,
    name: globalName || username,
  };
}
