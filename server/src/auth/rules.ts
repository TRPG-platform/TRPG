// 帳號 API 共用的小工具：cookie、token、密碼和暱稱規則、裝置名稱、頭像格式。
// 這個檔不連資料庫，免資料庫測試（server/tests/account-me.test.mjs）可以直接 import。
import { createHash } from 'node:crypto';
import type { Request, Response } from 'express';
import type { Me } from '@takoyaki/shared';
import { cookieSecurity } from './cookieSecurity.js';

export const COOKIE = 'sid';
export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
export const LOGIN_MAX_FAILS = 5; // 登入／改密碼：同一個 Email 密碼猜錯 5 次…（提案）
export const LOGIN_WINDOW_MINUTES = 15; // …在 15 分鐘內 → 先擋下來（提案）

// 資料庫只存 token 的 SHA-256，cookie 才放原文
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

// 現在往後／往前幾毫秒
export const fromNow = (ms: number) => new Date(Date.now() + ms);

// 從 Cookie 標頭拿 sid（不另外裝 cookie-parser）
// 編碼壞掉的 cookie（例如 sid=%E0）解不開，當作沒帶，免得變成 500
export function readSid(req: Request): string | undefined {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name !== COOKIE) continue;
    try {
      return decodeURIComponent(rest.join('='));
    } catch {
      return undefined;
    }
  }
  return undefined;
}

// httpOnly：JS 讀不到；SameSite=Lax：別的網站不能偷帶；正式環境加 secure，只走 https
export function setSidCookie(res: Response, token: string) {
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SEVEN_DAYS_MS,
    ...cookieSecurity(),
  });
}
export const clearSidCookie = (res: Response) =>
  res.clearCookie(COOKIE, { httpOnly: true, sameSite: 'lax', path: '/', ...cookieSecurity() });

// 次數限制要等幾秒：nth＝時間窗內「最近第 N 次」那筆的時間（沒有＝還沒滿 N 次，不用等）。
// 它滿一個時間窗後，窗內就剩不到 N 次。無條件進位，最少 1 秒
export function waitSeconds(nth: { createdAt: Date } | null, windowMinutes: number): number {
  if (!nth) return 0;
  const ms = nth.createdAt.getTime() + windowMinutes * 60_000 - Date.now();
  return Math.max(1, Math.ceil(ms / 1000));
}

// ---- 密碼與暱稱規則（註冊、重設密碼、修改密碼、改暱稱共用） ----

const PASSWORD_RE = /^(?=.*[A-Za-z])(?=.*[0-9])/; // 要有英文和數字
export const PASSWORD_RULE_MESSAGE = '密碼至少 6 個字，要有英文和數字';

/** 新密碼合不合規則：至少 6 個字、要有英文和數字、不超過 bcrypt 能看的 72 位元組。 */
export function isValidPassword(password: unknown): password is string {
  return (
    typeof password === 'string' &&
    password.length >= 6 &&
    Buffer.byteLength(password) <= 72 && // bcrypt 只看前 72 位元組
    PASSWORD_RE.test(password)
  );
}

export const DISPLAY_NAME_MESSAGE = '暱稱要 1–20 個字';

/** 暱稱去頭尾空白後 1–20 個字；合規則回傳整理好的暱稱，不合回 null。 */
export function normalizeDisplayName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.trim();
  // [...字串].length 才是真正的字數（emoji 算 1 個），跟資料庫 char_length 一樣
  const length = [...name].length;
  return length >= 1 && length <= 20 ? name : null;
}

// ---- 回傳給前端的「自己」（shared 的 Me）；絕不回傳密碼雜湊 ----

export const meSelect = {
  id: true,
  email: true,
  displayName: true,
  avatarUrl: true,
  createdAt: true,
  role: true,
} as const;

export type MeRow = {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  createdAt: Date;
  role: 'user' | 'admin';
};

export const toMe = (u: MeRow): Me => ({
  id: u.id,
  email: u.email,
  displayName: u.displayName,
  avatarUrl: u.avatarUrl,
  createdAt: u.createdAt.toISOString(),
  isAdmin: u.role === 'admin', // 只回是不是管理員，不回身分字串（#256）
});

// ---- 登入中的裝置：把 User-Agent 轉成「Chrome · Windows」 ----

const BROWSERS: [RegExp, string][] = [
  [/Edg(e|A|iOS)?\//, 'Edge'],
  [/OPR\/|Opera/, 'Opera'],
  [/Firefox\/|FxiOS\//, 'Firefox'],
  [/Chrome\/|CriOS\//, 'Chrome'],
  [/Safari\//, 'Safari'],
];
const SYSTEMS: [RegExp, string][] = [
  [/iPhone/, 'iPhone'],
  [/iPad/, 'iPad'],
  [/Android/, 'Android'],
  [/Windows/, 'Windows'],
  [/Mac OS X|Macintosh/, 'macOS'],
  [/CrOS/, 'ChromeOS'],
  [/Linux/, 'Linux'],
];

/** 只認常見的瀏覽器和系統，認不出來的部分不顯示；兩個都認不出來就是「未知的裝置」。 */
export function describeDevice(userAgent: string | null | undefined): string {
  const ua = userAgent ?? '';
  const browser = BROWSERS.find(([re]) => re.test(ua))?.[1];
  const system = SYSTEMS.find(([re]) => re.test(ua))?.[1];
  return [browser, system].filter(Boolean).join(' · ') || '未知的裝置';
}

// ---- 頭像格式：看檔案開頭的位元組判斷，不相信檔名或瀏覽器送來的類型 ----

export const MAX_AVATAR_BYTES = 5 * 1024 * 1024; // 跟前端一樣 5 MB
export type AvatarExtension = 'jpg' | 'png' | 'webp';
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** 不是 JPEG、PNG、WebP 時回 null。 */
export function detectAvatarType(data: Buffer): AvatarExtension | null {
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'jpg';
  if (data.length >= 8 && data.subarray(0, 8).equals(PNG_SIGNATURE)) return 'png';
  if (
    data.length >= 12 &&
    data.toString('latin1', 0, 4) === 'RIFF' &&
    data.toString('latin1', 8, 12) === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}
