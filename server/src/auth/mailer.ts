// 寄信：有填 RESEND_API_KEY 就用 Node 內建的 fetch 呼叫 Resend；沒填就照舊印在後端終端機。
// Resend API：https://resend.com/docs/api-reference/emails/send-email
import { ApiError } from '../errors.js';
import { requireLocalDelivery } from './localDelivery.js';

const RESEND_URL = 'https://api.resend.com/emails';
const DEFAULT_FROM = 'Takoyaki <onboarding@resend.dev>'; // Resend 測試寄件人，只能寄到註冊 Resend 的信箱
const DEFAULT_APP_URL = 'http://localhost:5173';
const TIMEOUT_MS = 10_000; // Resend 沒回應最多等 10 秒

export type Mail = { subject: string; text: string; html: string };

// 要不要真的寄信。NODE_ENV=test 一律不寄：check:full 會讀 server/.env，不能因為有填金鑰就寄出真的信
function readApiKey(): string | null {
  if (process.env.NODE_ENV === 'test') return null;
  return process.env.RESEND_API_KEY?.trim() || null;
}

/** 這個環境能不能寄送：沒填金鑰、又不是開發／測試模式 → 503。放在 API 最前面，免得白寫資料庫 */
export function requireMailDelivery() {
  if (!readApiKey()) requireLocalDelivery(process.env.NODE_ENV);
}

/** 寄一封信；沒填金鑰就改成把 logLine 印在終端機。寄失敗丟 503 delivery-failed */
export async function sendMail(to: string, mail: Mail, logLine: string): Promise<void> {
  const apiKey = readApiKey();
  if (!apiKey) {
    requireLocalDelivery(process.env.NODE_ENV);
    console.log(logLine);
    return;
  }

  let reason: string;
  try {
    const res = await fetch(RESEND_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'User-Agent': 'node', // Resend 規定一定要帶，沒帶會回 403
      },
      body: JSON.stringify({ from: process.env.MAIL_FROM?.trim() || DEFAULT_FROM, to, ...mail }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.ok) return;
    const body = (await res.json().catch(() => null)) as { name?: unknown } | null;
    reason = `HTTP ${res.status} ${typeof body?.name === 'string' ? body.name : ''}`.trim();
  } catch (err) {
    // 只記錯誤種類：金鑰格式不對時，fetch 的錯誤訊息會帶出金鑰原文
    reason = err instanceof Error ? err.name : 'unknown';
  }
  // 收件人、信件內容、金鑰都不寫進日誌
  console.error(`[寄信失敗] ${reason}`);
  throw new ApiError(503, 'delivery-failed', '信件寄送失敗，請稍後再試');
}

/** 註冊驗證碼信 */
export function verificationMail(code: string, minutes: number): Mail {
  return {
    subject: 'Takoyaki 註冊驗證碼',
    text: `你的註冊驗證碼是 ${code}，${minutes} 分鐘內有效。\n\n如果你沒有要註冊 Takoyaki，請忽略這封信。`,
    html:
      `<p>你的註冊驗證碼是：</p><p style="font-size:24px"><strong>${code}</strong></p>` +
      `<p>${minutes} 分鐘內有效。</p><p>如果你沒有要註冊 Takoyaki，請忽略這封信。</p>`,
  };
}

/** 重設密碼信；token 是 base64url，可以直接放進網址 */
export function passwordResetMail(token: string): Mail {
  const appUrl = (process.env.APP_URL?.trim() || DEFAULT_APP_URL).replace(/\/+$/, '');
  const link = `${appUrl}/forgot-password?token=${token}`;
  return {
    subject: 'Takoyaki 重設密碼',
    text: `請打開下面的連結設定新密碼，1 小時內有效：\n${link}\n\n如果你沒有要重設密碼，請忽略這封信。`,
    html:
      `<p>請打開下面的連結設定新密碼，1 小時內有效：</p><p><a href="${link}">${link}</a></p>` +
      `<p>如果你沒有要重設密碼，請忽略這封信。</p>`,
  };
}
